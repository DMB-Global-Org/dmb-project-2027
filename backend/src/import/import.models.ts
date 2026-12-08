import { Field, ID, InputType, Int, ObjectType } from '@nestjs/graphql';
import type { ImportPlan, PlannedRow } from './import.service.js';

/** One person of an Amway export and what the import does with them (decision 96). */
@ObjectType()
export class StructureImportRow {
  @Field(() => Int)
  line!: number;

  @Field(() => String, { nullable: true })
  partnerNumber!: string | null;

  @Field(() => String, { nullable: true })
  sponsorNumber!: string | null;

  /** ISO code, or null when the name in the file is not recognized. */
  @Field(() => String, { nullable: true })
  country!: string | null;

  @Field()
  countryName!: string;

  @Field(() => String, { nullable: true })
  firstName!: string | null;

  @Field(() => String, { nullable: true })
  lastName!: string | null;

  @Field(() => String, { nullable: true })
  email!: string | null;

  @Field(() => String, { nullable: true })
  phone!: string | null;

  /** Why the row is not imported (a SkipReason code); null when it is. */
  @Field(() => String, { nullable: true })
  skip!: string | null;

  /** FILE, EXISTING or ANCHOR; null for a skipped row. */
  @Field(() => String, { nullable: true })
  placement!: string | null;

  /** Partner number of the sponsor in the file or in the application. */
  @Field(() => String, { nullable: true })
  recommenderNumber!: string | null;

  /** The account the person goes under, when it exists already. */
  @Field(() => ID, { nullable: true })
  recommenderId!: string | null;

  static from(planned: PlannedRow): StructureImportRow {
    const row = new StructureImportRow();
    const { problems: _, ...data } = planned.row;
    Object.assign(row, data);
    row.skip = planned.skip;
    row.placement = planned.placement;
    row.recommenderNumber = planned.recommenderNumber;
    row.recommenderId = planned.recommenderId;
    return row;
  }
}

@ObjectType()
export class StructureImport {
  @Field(() => [StructureImportRow])
  rows!: StructureImportRow[];

  /** Rows that become (preview) or became (import) accounts. */
  @Field(() => Int)
  created!: number;

  @Field(() => Int)
  skipped!: number;

  static from(plan: ImportPlan, created?: number): StructureImport {
    const result = new StructureImport();
    result.rows = plan.rows.map((p) => StructureImportRow.from(p));
    result.created = created ?? plan.rows.filter((p) => !p.skip).length;
    result.skipped = plan.rows.filter((p) => p.skip).length;
    return result;
  }
}

/** What the page to set a password may know about its link. */
@ObjectType()
export class AccountSetupPreview {
  @Field()
  email!: string;

  @Field(() => Date)
  expiresAt!: Date;
}

@InputType()
export class CompleteAccountSetupInput {
  @Field()
  token!: string;

  @Field()
  password!: string;

  @Field()
  passwordConfirmation!: string;
}
