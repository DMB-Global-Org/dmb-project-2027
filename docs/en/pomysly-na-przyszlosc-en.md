# dMb Projekt 2027 – possible future features

Status as of 31.12.2026. Features that have been analysed but not approved for implementation. Nothing in this file is a decision or part of the specification; the proposals need confirmation before implementation.

## Deleting a person together with their whole substructure

Analysis of 16.12.2026 (backend 0.0.26). Status: **not being implemented now**.

### Idea

A SuperAdministrator (only them, to begin with) points at a person in the structure and deletes them together with their whole substructure, including people waiting to set a password and people in the waiting room. Importing the same file again recreates the deleted part. Main use: undoing a bad import.

### Condition for recreation

The import recognises people by Partner number and by e-mail (`backend/src/import/import.service.ts`, `takenOf`):

- a Partner number that belongs to any account (also one removed from the structure) or to an open waiting-room entry: the row is skipped,
- an e-mail that belongs to any account: the person goes to the waiting room instead of getting an account.

So the feature must **free the Partner numbers and e-mails**. The current "Remove from the structure" (decision 72, `AccountsService.removeFromStructure`) does not: the row keeps its number and e-mail, and the downline moves to the sponsor.

### What the feature would have to do

1. Collect the whole substructure, including people removed from it earlier (they have `recommender_id = null` and have to be found by `removed_recommender_id`). Otherwise they will block their numbers.
2. On the accounts, clear the Partner number and country, replace the e-mail with a technical one (the column is `not null`), remove the password, revoke sessions and password setup links. The row in `app.accounts` cannot be deleted: `app.audit_log` references it, and the log is immutable (trigger). In practice this is anonymization (rule 9); during implementation check the remaining personal data (first name, last name, phone, waiting room, invitations, outbox, values in the log) and the remaining foreign keys to accounts.
3. Close the open `app.import_waiting` entries of the branch (also those that point at a deleted account as the anchor or the stand-in sponsor) and revoke the invitation links to them and from the deleted people.
4. Delete the `app.pending_placements` entries of these accounts, so that the automaton (decision 101) does not move anybody later.
5. All in one transaction under `RelationLoader.lockOrg`, with a preview before running (number of accounts, including those with a password, number of waiting-room entries) and a log entry. A new action in the `can()` matrix, with tests.

### What a new import will not recreate

- People get new accounts: role General, no password, no profile and no consents. Anyone who had already activated goes through it again.
- Manual changes are lost: roles, statuses, pins, sponsor changes, e-mails entered for people in the waiting room (decision 107). The structure comes back as it is in the file.
- People who are not in the file do not come back, e.g. those who registered from a link after the import.
- After deleting person X, the anchor of the new import has to be somebody above X. X comes back if they are an imported row of that file.

### To settle before implementation

1. **A Platinum in the substructure.** Proposal: deletion stops at the boundary of a detached Platinum organization, like the downline does.
2. **Accounts that already have a password.** Proposal: blocked by default; the SuperAdministrator has to tick "delete activated accounts too" explicitly.

## Sending the meeting link from the application

Recorded 31.12.2026. Status: **not implemented for now**. Today the Partner sends the link to a permanent Zoom room by hand, by e-mail or WhatsApp. In the future the application could send it to a Contact with a ready text.
