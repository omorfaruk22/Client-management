import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { jwtVerify } from "jose";
import type { Request } from "express";
import { getUserById } from "../../../src/lib/repo";
import { can } from "../../../src/lib/permissions";
import type { UserWithRole } from "../../../src/lib/types";

const SECRET = new TextEncoder().encode(
  process.env.AUTH_SECRET ?? "dev-only-secret-please-change-1234567890",
);

export const PERMISSION_KEY = "required_permission";
export const PUBLIC_KEY = "public_route";

/** `@Public()` — the only routes that skip the session check (health probe). */
export const Public = () => SetMetadata(PUBLIC_KEY, true);

/** `@Require("invoices.read")` — the guard enforces it before the handler runs. */
export const Require = (permission: string) => SetMetadata(PERMISSION_KEY, permission);

export type AuthedRequest = Request & { user: UserWithRole };

async function tokenFrom(request: Request) {
  const header = request.headers.authorization;
  if (header?.startsWith("Bearer ")) return header.slice(7).trim();
  const cookie = request.headers.cookie ?? "";
  const match = cookie.match(/(?:^|;\s*)cms_session=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

@Injectable()
export class AuthGuard implements CanActivate {
  private readonly reflector = new Reflector();

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean | undefined>(PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<AuthedRequest>();
    const token = await tokenFrom(request);
    if (!token) {
      throw new UnauthorizedException("Missing session token (Bearer header or cms_session cookie)");
    }

    let userId: string | null = null;
    try {
      const { payload } = await jwtVerify(token, SECRET);
      userId = typeof payload.sub === "string" ? payload.sub : null;
    } catch {
      throw new UnauthorizedException("Session token is invalid or expired");
    }
    if (!userId) throw new UnauthorizedException("Session token has no subject");

    const user = await getUserById(userId);
    if (!user || user.status === "inactive") throw new UnauthorizedException("Account is not active");

    const required = this.reflector.getAllAndOverride<string | undefined>(PERMISSION_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (required && !can(user.permissions, required)) {
      throw new ForbiddenException(`Missing permission: ${required}`);
    }

    request.user = user;
    return true;
  }
}
