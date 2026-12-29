import { Field, ID, ObjectType } from '@nestjs/graphql';
import type { AuthContext } from './auth.types.js';

/** The logged-in account as the client sees it. */
@ObjectType()
export class Viewer {
  @Field(() => ID)
  id!: string;

  @Field()
  email!: string;

  /** Amway qualification; null for the SuperAdministrator (decision 122). */
  @Field(() => String, { nullable: true })
  role!: string | null;

  @Field()
  isAdministrator!: boolean;

  @Field()
  isSuperAdmin!: boolean;

  @Field()
  state!: string;

  @Field()
  locale!: string;

  @Field()
  mfaEnabled!: boolean;

  static from(auth: AuthContext): Viewer {
    const viewer = new Viewer();
    viewer.id = auth.accountId;
    viewer.email = auth.email;
    viewer.role = auth.actor.role;
    viewer.isAdministrator = auth.actor.isAdministrator;
    viewer.isSuperAdmin = auth.actor.isSuperAdmin;
    viewer.state = auth.actor.state;
    viewer.locale = auth.locale;
    viewer.mfaEnabled = auth.mfaEnabled;
    return viewer;
  }
}
