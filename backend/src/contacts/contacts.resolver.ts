import { Args, Context, ID, Mutation, Query, Resolver } from '@nestjs/graphql';
import type { AuthContext, GqlContext } from '../auth/auth.types.js';
import { requestMeta } from '../auth/cookies.js';
import { RequireAuth } from '../auth/current-actor.decorator.js';
import {
  firstInvalidField,
  parseId,
  partnerCountry,
  partnerNumber,
} from '../common/field-schemas.js';
import { appError } from '../common/graphql-error.js';
import { configuredCountries } from '../common/partner-countries.js';
import {
  Contact,
  ContactCard,
  ContactEventInput,
  ContactInput,
  ContactsOverview,
} from './contacts.models.js';
import {
  contactEventSchema,
  contactSchema,
  type ContactData,
  type ContactEventData,
} from './contacts.schemas.js';
import { ContactsService } from './contacts.service.js';

function parse(input: ContactInput): ContactData {
  const parsed = contactSchema.safeParse(input);
  if (!parsed.success) {
    throw appError('VALIDATION_FAILED', {
      field: firstInvalidField(parsed.error),
    });
  }
  return parsed.data;
}

function parseEvent(input: ContactEventInput): ContactEventData {
  const parsed = contactEventSchema.safeParse(input);
  if (!parsed.success) {
    throw appError('VALIDATION_FAILED', {
      field: firstInvalidField(parsed.error),
    });
  }
  return parsed.data;
}

@Resolver(() => Contact)
export class ContactsResolver {
  constructor(private readonly contacts: ContactsService) {}

  @Query(() => ContactsOverview)
  contactsOverview(
    @RequireAuth() auth: AuthContext,
  ): Promise<ContactsOverview> {
    return this.contacts.overview(auth, configuredCountries());
  }

  /** A mutation: opening a card may be logged and clears "inherited". */
  @Mutation(() => ContactCard)
  openContact(
    @Args('id', { type: () => ID }) id: string,
    @RequireAuth() auth: AuthContext,
    @Context() ctx: GqlContext,
  ): Promise<ContactCard> {
    return this.contacts.card(auth, parseId(id), requestMeta(ctx.req));
  }

  @Mutation(() => Boolean)
  async acceptPartnerRules(
    @Args('textId', { type: () => ID }) textId: string,
    @RequireAuth() auth: AuthContext,
    @Context() ctx: GqlContext,
  ): Promise<boolean> {
    await this.contacts.acceptRules(
      auth,
      parseId(textId),
      requestMeta(ctx.req),
    );
    return true;
  }

  /** Returns the registration link, shown once. */
  @Mutation(() => String)
  inviteContact(
    @Args('id', { type: () => ID }) id: string,
    @Args('partnerNumber') number: string,
    @Args('partnerCountry') country: string,
    @RequireAuth() auth: AuthContext,
    @Context() ctx: GqlContext,
  ): Promise<string> {
    const parsedNumber = partnerNumber.safeParse(number);
    if (!parsedNumber.success) {
      throw appError('VALIDATION_FAILED', { field: 'partnerNumber' });
    }
    const parsedCountry = partnerCountry.safeParse(country);
    if (!parsedCountry.success) {
      throw appError('VALIDATION_FAILED', { field: 'country' });
    }
    return this.contacts.invite(
      auth,
      parseId(id),
      {
        partnerNumber: parsedNumber.data,
        partnerCountry: parsedCountry.data,
      },
      requestMeta(ctx.req),
    );
  }

  @Mutation(() => Boolean)
  async dismissContactDeparture(
    @Args('id', { type: () => ID }) id: string,
    @RequireAuth() auth: AuthContext,
  ): Promise<boolean> {
    await this.contacts.dismissDeparture(auth, parseId(id));
    return true;
  }

  @Mutation(() => Boolean)
  async dismissContactFormNotice(
    @Args('id', { type: () => ID }) id: string,
    @RequireAuth() auth: AuthContext,
  ): Promise<boolean> {
    await this.contacts.dismissFormNotice(auth, parseId(id));
    return true;
  }

  @Mutation(() => Contact)
  createContact(
    @Args('input') input: ContactInput,
    @RequireAuth() auth: AuthContext,
    @Context() ctx: GqlContext,
  ): Promise<Contact> {
    return this.contacts.create(auth, parse(input), requestMeta(ctx.req));
  }

  @Mutation(() => Contact)
  updateContact(
    @Args('id', { type: () => ID }) id: string,
    @Args('input') input: ContactInput,
    @RequireAuth() auth: AuthContext,
    @Context() ctx: GqlContext,
  ): Promise<Contact> {
    return this.contacts.update(
      auth,
      parseId(id),
      parse(input),
      requestMeta(ctx.req),
    );
  }

  @Mutation(() => Boolean)
  async addContactEvent(
    @Args('contactId', { type: () => ID }) contactId: string,
    @Args('input') input: ContactEventInput,
    @RequireAuth() auth: AuthContext,
    @Context() ctx: GqlContext,
  ): Promise<boolean> {
    await this.contacts.addEvent(
      auth,
      parseId(contactId),
      parseEvent(input),
      requestMeta(ctx.req),
    );
    return true;
  }

  @Mutation(() => Boolean)
  async updateContactEvent(
    @Args('id', { type: () => ID }) id: string,
    @Args('input') input: ContactEventInput,
    @RequireAuth() auth: AuthContext,
    @Context() ctx: GqlContext,
  ): Promise<boolean> {
    await this.contacts.updateEvent(
      auth,
      parseId(id),
      parseEvent(input),
      requestMeta(ctx.req),
    );
    return true;
  }

  @Mutation(() => Boolean)
  async deleteContactEvent(
    @Args('id', { type: () => ID }) id: string,
    @RequireAuth() auth: AuthContext,
    @Context() ctx: GqlContext,
  ): Promise<boolean> {
    await this.contacts.deleteEvent(auth, parseId(id), requestMeta(ctx.req));
    return true;
  }

  @Mutation(() => Boolean)
  async deleteContact(
    @Args('id', { type: () => ID }) id: string,
    @RequireAuth() auth: AuthContext,
    @Context() ctx: GqlContext,
  ): Promise<boolean> {
    await this.contacts.remove(auth, parseId(id), requestMeta(ctx.req));
    return true;
  }
}
