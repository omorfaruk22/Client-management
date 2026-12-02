import "reflect-metadata";
import { Module, ValidationPipe } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { ClientsController } from "./clients.controller";
import { FinanceController } from "./finance.controller";
import { WorkController } from "./work.controller";
import { SystemController } from "./system.controller";
import { AuthController } from "./auth.controller";
import { AuthGuard } from "./auth";

@Module({
  controllers: [
    AuthController,
    SystemController,
    ClientsController,
    FinanceController,
    WorkController,
  ],
})
class AppModule {}

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { logger: ["error", "warn", "log"] });
  app.setGlobalPrefix("api/v1");
  app.useGlobalGuards(new AuthGuard());
  app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: false }));
  app.enableCors({
    origin: true,
    credentials: true,
  });
  const port = Number(process.env.API_PORT ?? 3101);
  await app.listen(port, "0.0.0.0");
  console.log(`[api] ClientDesk REST v1 listening on http://0.0.0.0:${port}/api/v1`);
}

void bootstrap();
