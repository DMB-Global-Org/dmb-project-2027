import { join } from 'node:path';
import { ApolloDriver, ApolloDriverConfig } from '@nestjs/apollo';
import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { GraphQLModule } from '@nestjs/graphql';
import { AccountsModule } from './accounts/accounts.module.js';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AuthModule } from './auth/auth.module.js';
import { MessagesModule } from './messages/messages.module.js';
import { ContactsModule } from './contacts/contacts.module.js';
import { GuestModule } from './guest/guest.module.js';
import type { GqlContext } from './auth/auth.types.js';
import { GraphQLErrorFilter } from './common/graphql-error.filter.js';
import { validateEnv } from './config/env.js';
import { DatabaseModule } from './db/database.module.js';
import { HealthModule } from './health/health.module.js';
import { ImportModule } from './import/import.module.js';
import { InvitationsModule } from './invitations/invitations.module.js';
import { MailingModule } from './mailing/mailing.module.js';
import { MfaModule } from './mfa/mfa.module.js';
import { PasswordResetModule } from './password-reset/password-reset.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    GraphQLModule.forRoot<ApolloDriverConfig>({
      driver: ApolloDriver,
      autoSchemaFile: join(process.cwd(), 'schema.gql'),
      sortSchema: true,
      // Resolvers and the auth guard need the raw request and response (cookies, IP).
      context: ({ req, res }: GqlContext) => ({ req, res }),
    }),
    DatabaseModule,
    AuthModule,
    MfaModule,
    PasswordResetModule,
    InvitationsModule,
    ImportModule,
    AccountsModule,
    MailingModule,
    ContactsModule,
    MessagesModule,
    GuestModule,
    HealthModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    { provide: APP_FILTER, useClass: GraphQLErrorFilter },
  ],
})
export class AppModule {}
