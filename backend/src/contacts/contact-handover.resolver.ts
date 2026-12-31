import {
  Args,
  Context,
  Field,
  ID,
  Mutation,
  ObjectType,
  Query,
  Resolver,
} from '@nestjs/graphql';
import type { AuthContext, GqlContext } from '../auth/auth.types.js';
import { requestMeta } from '../auth/cookies.js';
import { RequireAuth } from '../auth/current-actor.decorator.js';
import { email, parseId } from '../common/field-schemas.js';
import { appError } from '../common/graphql-error.js';
import { ContactHandoverService } from './contact-handover.service.js';

@ObjectType()
export class HandoverPerson {
  @Field(() => ID)
  id!: string;

  @Field()
  name!: string;
}

@ObjectType()
export class ReassignableContacts {
  @Field(() => [HandoverPerson])
  contacts!: HandoverPerson[];

  @Field(() => [HandoverPerson])
  recipients!: HandoverPerson[];
}

function parseEmail(address: string): string {
  const parsed = email.safeParse(address);
  if (!parsed.success) {
    throw appError('VALIDATION_FAILED', { field: 'email' });
  }
  return parsed.data;
}

@Resolver()
export class ContactHandoverResolver {
  constructor(private readonly handover: ContactHandoverService) {}

  @Query(() => HandoverPerson)
  handoverRecipient(
    @Args('contactId', { type: () => ID }) contactId: string,
    @Args('email') address: string,
    @RequireAuth() auth: AuthContext,
  ): Promise<HandoverPerson> {
    return this.handover.recipient(
      auth,
      parseId(contactId),
      parseEmail(address),
    );
  }

  @Mutation(() => Boolean)
  async handOverContact(
    @Args('contactId', { type: () => ID }) contactId: string,
    @Args('email') address: string,
    @RequireAuth() auth: AuthContext,
    @Context() ctx: GqlContext,
  ): Promise<boolean> {
    await this.handover.handOver(
      auth,
      parseId(contactId),
      parseEmail(address),
      requestMeta(ctx.req),
    );
    return true;
  }

  @Query(() => ReassignableContacts, { nullable: true })
  reassignableContacts(
    @Args('accountId', { type: () => ID }) accountId: string,
    @RequireAuth() auth: AuthContext,
  ): Promise<ReassignableContacts | null> {
    return this.handover.reassignable(auth, parseId(accountId));
  }

  @Mutation(() => Boolean)
  async reassignContacts(
    @Args('accountId', { type: () => ID }) accountId: string,
    @Args('contactIds', { type: () => [ID] }) contactIds: string[],
    @Args('recipientId', { type: () => ID }) recipientId: string,
    @RequireAuth() auth: AuthContext,
    @Context() ctx: GqlContext,
  ): Promise<boolean> {
    await this.handover.reassign(
      auth,
      parseId(accountId),
      contactIds.map(parseId),
      parseId(recipientId),
      requestMeta(ctx.req),
    );
    return true;
  }
}
