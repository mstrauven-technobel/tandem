import { Global, Inject, Module, type OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createPrismaClient, enableSecureDelete, PrismaClient } from '@tandem/db';
import type { AppConfig } from '../config/app-config.js';

/**
 * One Prisma client for the whole API, injected by its class (`@Inject(PrismaClient)`). Use cases
 * receive it at construction, without a port (ADR-0007). A deleted group leaves nothing in the file
 * (`enableSecureDelete`): the API is the only process that deletes personal data.
 */
@Global()
@Module({
  providers: [
    {
      provide: PrismaClient,
      useFactory: async (config: ConfigService<AppConfig, true>) => {
        const prisma = createPrismaClient(config.get('DATABASE_URL', { infer: true }));
        await enableSecureDelete(prisma);
        return prisma;
      },
      inject: [ConfigService],
    },
  ],
  exports: [PrismaClient],
})
export class DatabaseModule implements OnApplicationShutdown {
  constructor(@Inject(PrismaClient) private readonly prisma: PrismaClient) {}

  async onApplicationShutdown(): Promise<void> {
    await this.prisma.$disconnect();
  }
}
