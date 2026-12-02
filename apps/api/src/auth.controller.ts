import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  NotFoundException,
  Post,
  Req,
  UnauthorizedException,
} from "@nestjs/common";
import bcrypt from "bcryptjs";
import { SignJWT } from "jose";
import type { Request } from "express";
import { Public } from "./auth";
import { findUserByEmail, getUserById, logAudit, touchLastLogin } from "../../../src/lib/repo";
import {
  RefreshTokenError,
  issueRefreshToken,
  rotateRefreshToken,
  revokeRefreshToken,
} from "../../../src/lib/refresh";

const SECRET = new TextEncoder().encode(
  process.env.AUTH_SECRET ?? "dev-only-secret-please-change-1234567890",
);

/** Same HS256 session token the web app issues, so either surface accepts it. */
async function accessToken(userId: string) {
  return new SignJWT({ sub: userId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(SECRET);
}

interface LoginBody {
  email?: string;
  password?: string;
}

interface RefreshBody {
  refreshToken?: string;
}

function refreshTokenFrom(request: Request, body?: RefreshBody) {
  if (body?.refreshToken) return body.refreshToken.trim();
  const cookie = request.headers.cookie ?? "";
  const match = cookie.match(/(?:^|;\s*)cms_refresh=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

@Controller("auth")
export class AuthController {
  /** Password sign-in: short-lived access token plus a rotating refresh token. */
  @Public()
  @Post("login")
  @HttpCode(200)
  async login(@Body() body: LoginBody, @Req() request: Request) {
    const email = (body.email ?? "").trim().toLowerCase();
    const password = body.password ?? "";
    if (!email || !password) throw new BadRequestException("email and password are required");

    const record = await findUserByEmail(email);
    const stored = record?.passwordHash ?? "";
    const passwordOk = stored ? await bcrypt.compare(password, stored) : false;
    // Generic message: never reveal whether the address exists.
    if (!record || !passwordOk) {
      if (record) {
        await logAudit({
          userId: record.id,
          userName: record.name,
          module: "auth",
          action: "login_failed",
          recordId: record.id,
          message: `Failed API sign-in for ${record.email}`,
        });
      }
      throw new UnauthorizedException("Invalid email or password");
    }
    // Missing status means active; only an explicit "inactive" blocks sign-in.
    if (record.status === "inactive") throw new UnauthorizedException("Account is not active");
    if (record.twoFactorEnabled) {
      throw new UnauthorizedException(
        "This account requires two-factor authentication; sign in from the web app",
      );
    }

    const user = await getUserById(record.id);
    if (!user) throw new UnauthorizedException("Invalid email or password");

    const refresh = await issueRefreshToken(user.id, {
      userAgent: request.headers["user-agent"] ?? null,
    });
    await touchLastLogin(user.id);
    await logAudit({
      userId: user.id,
      userName: user.name,
      module: "auth",
      action: "login",
      recordId: user.id,
      message: `API sign-in for ${user.email}`,
    });

    return {
      accessToken: await accessToken(user.id),
      refreshToken: refresh.token,
      tokenType: "Bearer",
      expiresIn: refresh.expiresIn,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.roleName,
        permissions: user.permissions,
      },
    };
  }

  /** Rotation: the presented token is exchanged and can never be used again. */
  @Public()
  @Post("refresh")
  @HttpCode(200)
  async refresh(@Body() body: RefreshBody, @Req() request: Request) {
    const token = refreshTokenFrom(request, body);
    if (!token) throw new BadRequestException("refreshToken is required");

    try {
      const rotated = await rotateRefreshToken(token, {
        userAgent: request.headers["user-agent"] ?? null,
      });
      const user = await getUserById(rotated.userId);
      if (!user || user.status === "inactive") throw new UnauthorizedException("Account is not active");
      return {
        accessToken: await accessToken(user.id),
        refreshToken: rotated.token,
        tokenType: "Bearer",
        expiresIn: rotated.expiresIn,
      };
    } catch (error) {
      if (error instanceof RefreshTokenError) {
        throw new UnauthorizedException({ code: error.code, message: error.message });
      }
      throw error;
    }
  }

  /** Revokes the whole token family behind the presented refresh token. */
  @Public()
  @Post("logout")
  @HttpCode(200)
  async logout(@Body() body: RefreshBody, @Req() request: Request) {
    const token = refreshTokenFrom(request, body);
    if (!token) throw new BadRequestException("refreshToken is required");
    const revoked = await revokeRefreshToken(token, "logout");
    if (!revoked) throw new NotFoundException("Refresh token is not recognised");
    return { ok: true };
  }
}
