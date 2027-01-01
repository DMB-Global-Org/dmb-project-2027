> Translation of `docs/pl/specyfikacja.md`. The Polish version is binding.

# dMb Projekt 2027 – preliminary specification

Status as of 01.01.2027 · Marek Kustosz. First version: 01.11.2026 (after the feature description of 30.10.2026). Copied into the repository on 19.11.2026; supplemented on 19–20.11.2026 with decisions 62–81, then on an ongoing basis until 29.12.2026.

Live working version: https://claude.ai/code/artifact/79b03467-e381-4fce-92c2-a7f26ab27b24
Event Storming board: https://miro.com/app/board/uXjVHiUeyUM=/

## Goal and scope

The application has three main goals:

1. **Partner education**: providing educational content matched to the Partner's level of qualification.
2. **Contact management**: keeping the history of everyone who has come into contact with DMB in any way (was invited, saw the plan), whether they did not respond, became a Customer or a Partner.
3. **E-marketing** (later stage): active e-marketing about the activities of DMB Global, based on data about Contacts and the marketing consents collected.

dMb Projekt 2027 is an application for the DMB Global (Dynamic Modern Business Global) structure. It has three areas:

1. **Document repository**: video, voice recordings, texts and presentations. Access to them depends on the user's role.
2. **Structure management**: registration and verification of Partners, account activation by a Platinum, an Administrator or a SuperAdministrator, roles, statuses and promotions, separate storage of Platinum structures.
3. **Contacts**: records of the people Partners talk to about cooperation or products (BOM, POM, QMRA test), with registration on a smartphone, consents and an event history.

At the start the most important things are registration, verification and activation of accounts and the Platinum role, because the way data is stored depends on it.

**Deadline**: the features from the description of 30.10.2026 (accounts, roles, statuses, account administration, mailing) are to be ready by 30.11.2026.

The application is multilingual from the start. Initially: Polish (primary), German and English. Later the languages of the Baltic states, Czech, Slovak and Hungarian may be added, so adding a language must not require code changes.

The first version is a web application that works on computers and in the browsers of mobile devices (responsive layout). The backend is a separate application with an API, to which a mobile application will later connect in the same way.

Notifications: e-mail from the start. SMS or WhatsApp; the same channel will be used for phone verification, and the choice depends on the availability and price of the services. Web push notifications in the browser, if technically feasible (on the iPhone they work only after the application is added to the home screen).

## Glossary

These names apply in this document, on the Event Storming board and later in the code.

| Term | Meaning |
| --- | --- |
| Partner | A person with the status of Amway Business Owner or Amway Member Plus (Stały Klient Plus), holding a number: ABO# (EN), Numer PA (PL), Geschäftspartnernummer (DE/AT). Formerly "associate" (współpracownik). |
| Customer | A person in the records who is interested in products (after a BOM, POM or QMRA). May have an Amway customer number (with country of issue) but need not; the application treats both alike (decision 134). |
| Contact | Every person who has left contact data with a Partner, even just "let me know". Contact, Customer and Partner are stages of one record (decision 134). |
| Care Partner | The Partner a Contact or Customer works with; only they see the full data (decisions 140 and 142). |
| Event | A BOM, POM or QMRA test recorded on the person: kind, date, Partner (decision 143). |
| Partner number | ABO# / Numer PA / Geschäftspartnernummer, tied to the country that issued it. Formerly "ID in the structure". |
| Country group (SLOS/CLOS) | Countries that Amway joined into one market (Single / Consolidated Line of Sponsorship); a Partner may sponsor people from the countries of their group. Poland's group: PL, SI, SK, HU, RO, HR, BG, CZ, LV, EE, LT, UA, TR (decision 92). |
| Sponsor (Rekomendujący) | The Partner who directly brought a person into the structure (usually the one who invited them to a BOM). |
| Role | Amway qualification, level of access to information and educational resources: General, Foundation, Builder, Silver, Platinum, Emerald, Diamond. Administrator is a separate flag “Is an Administrator”, and the SuperAdministrator is a system account (decision 122). |
| Platinum (Platyna) | A person with the Platinum role. Administrator of their organization: activates accounts, changes roles and statuses, promotes to Platinum. Promotion to Platinum separates their organization into its own database schema. |
| Direct Platinum | The first person with the Platinum role in a given user's upline of sponsorship. |
| Status | Additional information about the account holder: Operative, Non-operative, LeaderClub, GoMagic, DiamondSchool. Updated by the direct Platinum. |
| Platinum structure | Everyone under a given Platinum (down to the next Platinum below). |
| BOM | Business Opportunity Meeting: a meeting about business opportunities, online or in person. Formerly "BP" (business plan presentation). |
| POM | Product Opportunity Meeting: a meeting about dMb/Amway products and solutions, e.g. from the wellbeing area (QMRA, MyBODY.ID). The list of solutions is open. |
| QMRA | A body composition examination (from "Quantum Magnetic Resonance Analyser"), presented at a POM or as a separate event. Formerly "MRA". We do not use the name "bioresonance". |
| MyBODY.ID test | A wellbeing solution presented at a POM: a paid genetic test carried out anonymously by an external laboratory, preceded by a group conversation and an individual meeting. |
| Marketing consents | Consent to e-mail or SMS notifications about events, products and services. |

## Roles and hierarchy

A role describes the level of access to information and educational resources. Roles are predefined, and every higher role includes the permissions of the lower ones (status after the description of 30.10.2026).

1. **General** (Ogólne; shown as "none" in the interface, decision 113): assigned automatically when the account is created.
2. **Foundation**
3. **Builder**
4. **Silver**
5. **Platinum**: at the moment of promotion the user's whole organization is separated into its own area and shielded from viewing by users in the upline of sponsorship. Gives practically full access to the repository.
6. **Emerald** and 7. **Diamond** (decision 123): levels above Platinum, only for Platinums (heads of organizations), with the permissions and effects of a Platinum. A change between Platinum, Emerald and Diamond does not create a new organization and detaches nothing. It is set by whoever changes the status of a Platinum (the SuperAdministrator, a Platinum or an Administrator higher in the line).
8. **Administrator** (the flag “Is an Administrator”, decision 122): not a role on the list but a separate flag that an account of any qualification can have, anywhere in the structure. Gives permissions over all accounts below them, in the whole downline of recommendation. The downline ends at the boundary of a detached Platinum organization, just as for an ordinary Partner. The flag is set and removed by the SuperAdministrator (on any account) and by a Platinum (on any account of their organization, except themselves and another Platinum); an Administrator does not pass it on. An Administrator account can also be created without a Partner number (decision 97): it has the qualification “General” and the flag, a recommender and a place in the tree, acts only in its own downline, is not subject to the SLOS/CLOS country rule and does not import a structure; such an account is created by a Platinum in their organization or by the SuperAdministrator.
9. **SuperAdministrator**: a system account, not a qualification; for now there is one, created when the application is launched, and the whole structure starts with it. Creates the first accounts, appoints Administrators wherever they are in the structure, and invites and promotes Platinums.

The Gold role was deliberately removed, and the names Foundation and Builder replaced Bronze Foundation and Bronze Builder.

The General, Foundation, Builder and Silver roles are flags for access to resources and have no effect on the structure. Structurally only Platinum counts (detaching the organization); a Platinum is recognized by an entry in the Platinum registry, not by the role value alone.

**Status** is additional information about the account holder, independent of the role: Operative, Non-operative, LeaderClub, GoMagic, DiamondSchool. It is updated by the direct Platinum, i.e. the first person with the Platinum role in the upline of sponsorship. “Operative” and “Non-operative” describe the kind of activity of the Partner and a certain level of access within the organization (for now informational only); not to be confused with the account state (account activation is a separate field). A new account gets the status Operative.

Titles (pins) above Platinum, e.g. Sapphire, Pearl, Ruby (Emerald and Diamond are qualifications, decision 123), are not roles and give no additional permissions. The pin stays a separate field next to the Status. The Platinum enters it manually on their own account.

**Permissions by role**

| Role | Creates accounts | Activates, blocks and unblocks | Changes roles | Sets the Administrator flag | Changes statuses | Promotes to Platinum | Changes the sponsor | Resets 2FA |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| General, Foundation, Builder, Silver | yes, in their own organization | no | no | no | no | no | yes, in their downline | yes, in their own downline |
| Platinum, Emerald, Diamond | yes, in their own organization | yes, in their own organization | yes, in their own organization | yes, in their own organization, except themselves and another Platinum | yes, in their own organization | yes, in their own organization | yes, in their organization | yes, in their own organization |
| Administrator (flag) | yes, in their downline | yes | yes | no | yes | yes | yes, in their downline | yes, in their own downline |
| SuperAdministrator | yes | yes | yes | yes | yes | yes | yes | yes |

Nobody can change their own role, and a Platinum also does not change their own status. The role and status of a Platinum are changed by a Platinum in their upline of recommendation (the nearest or a higher one, e.g. the Platinum of a Platinum), any Administrator in the upline, or the SuperAdministrator. They see the account of the Platinum itself, but not their detached organization. Every Platinum structure is completely separate. The previous Platinum sees only a marker at the place where the new Platinum organization was detached.

## Area 1: Document repository

A user sees only the materials their role entitles them to.

- **Types of materials**: video, voice recording, text document, presentation. A material may have several language versions. By default the user sees the version in their language (or, when it is missing, the Polish one) and can switch to another.
- **Access rule**: every material has a minimum role, and people with that role or higher see it. Promotion to a higher role keeps access to all materials of the lower roles and adds the materials of the new level.
- **Basic functions**: browsing by category, search, playing video and audio in the application, previewing presentations.
- **Adding materials**: materials are added and given a minimum role by the SuperAdministrator and Administrators.

## Area 2: Accounts and structure

An account has three states: **pending activation** → **active** ↔ **blocked**. Stage 1: a pending account can log in only to complete its profile; it has no operational capabilities (sponsoring, generating links, creating accounts etc.) and no access to the repository. When the holder gives all the required information and grants the consents, the account automatically gets the "profile completed" marker, and the authorized person (a Platinum in their own organization, an Administrator or the SuperAdministrator) gets a message. That person activates the account (only after the profile is completed, decision 95) and gives it the right role; activation (stage 2) turns on all operational capabilities and access to the materials of the General role. The account state is separate from the Status, which is only information updated by the direct Platinum. Every Partner, whatever their role, sees the whole structure below them, except detached Platinum organizations, with all account data.

**An account's path from creation to activation**

| Step | Account from a registration link | Account from an import | Account state | Profile |
| --- | --- | --- | --- | --- |
| 1. Account creation | the holder fills in the form from the link, including setting a password, and is logged in at once | a person in the upline imports the structure; the account has no password yet | Pending activation | to be completed |
| 2. Access to the account | already has it (password from step 1) | the holder gets a link valid for 7 days and sets a password | Pending activation | to be completed |
| 3. Completing the profile | the holder enters or checks the first name, last name and phone, and accepts the consents | the same | Pending activation | complete; the authorized person gets an e-mail (only once) |
| 4. Activation | the authorized person activates the account | the same | Active | complete |

Setting a password alone changes neither the account state nor the profile state. The profile becomes complete in step 3, and activation is possible only after it (decisions 73, 85, 95, 96). A profile that was completed once stays complete. Until the activation it is read-only (decision 117); after the activation the owner changes it freely.

**Methods of creating accounts**

| Method | The creator must know | What the account holder receives | What the holder gives |
| --- | --- | --- | --- |
| Manual account creation (login = e-mail) | e-mail address | notification that the account was created | password, phone number used in WhatsApp |
| E-mail invitation | e-mail address | e-mail with a link to the registration form | password, e-mail address, phone number used in WhatsApp |
| Link or QR code | phone number used in WhatsApp | message with a link or QR code to the form | password, e-mail address, phone number used in WhatsApp |

Before activation a Partner's account is completed with the data agreed earlier:

- first name and last name,
- Partner number (ABO# / Numer PA / Geschäftspartnernummer) and the country that issued it (empty only for an Administrator without a number, decision 97),
- number of the direct sponsor (with an e-mail invitation or a link it follows from the link: the inviting person or a person from their downline chosen when the link was generated),
- consents.

**First accounts and login**

- Accounts are created from registration links, not from a publicly available form. The form contains: e-mail address, password (with confirmation), country (chosen from a list, PL by default) and the account holder's Partner number. The remaining data is completed before activation. The link can be opened many times to start registration, but it expires as soon as the account is saved, and without saving 72 hours after it was generated. The recipient of the link (e-mail or phone) is required when generating it; the link itself is shown only once (decision 82).
- A second way: import of an Amway structure export (decision 96). Accounts are created without a password; the holder sets it from a link valid for 7 days that a person in the upline sends, then completes the profile and consents. The file may be in Polish or English, and rows from the countries of the organization's SLOS/CLOS group are imported (decision 98). When the first row of the file is the person the import is made for, it is skipped and only their downline is imported (decision 99). After the import a report remains with the skipped people and the reasons, and the log holds the counts of the skipped by reason (decision 100). People with a missing or used e-mail go to the waiting room, from which the upline invites them with a link, and the automaton puts them and their people in their remembered place in the structure (decision 101). Instead of a link, the upline may also type in the person's e-mail address: an account without a password is then created, like from the import, put in the same place, and the link to set the password is sent separately (decision 107). The recommender of a person from the file is determined by the “ABO Level” / “Poziom PA” column and the order of the rows: it is the nearest person above with a level lower by one (decision 109).
- Country of the Partner number (decisions 92 and 94): a two-letter ISO code, chosen from the list (entry "PL - Poland": code and name in the interface language, ordered by code) of countries of the organization's SLOS/CLOS group, i.e. the group of the country of its root Platinum (for an organization from Poland: PL, SI, SK, HU, RO, HR, BG, CZ, LV, EE, LT, UA, TR). A link of the "Platinum" kind allows any configured country. The number is digits only, 6–12 characters; the pair country + number is unique.
- The link carries the sponsor and the organization, so the form does not ask for the number of the sponsor or the Platinum. The direct Platinum follows from the organization schema and is not an account field. When generating a link, the inviter may name themselves or a person from their downline as the sponsor.
- The first accounts are Platinums. The SuperAdministrator generates a link of the "Platinum" kind; after the form is filled in, the application creates a new schema and creates the account in it as the root of the organization with the Platinum role (promotion of an organization with an empty downline). The number of the Platinum's sponsor (a person outside the organization, often outside the application) is a declaration that gets linked once that person appears in the application. The account of such a Platinum is not active at once: it goes through the same two stages as any account.
- Login: e-mail and password (the password has to be confirmed when it is set; it has 10–128 characters, with no required character classes, decision 115), an own solution in the backend. The e-mail address is verified with a six-digit code when setting the password from a link and when registering from a link (decision 116). Notifications and invitations are sent by MailerSend. Whoever forgets the password uses “I forgot my password” on the login page (decision 125): a one-time link valid for an hour goes to the login address (at most 1 a minute and 3 an hour; a new one cancels the previous one). The answer of the application does not reveal whether an account exists. A blocked account gets no link, and an account without a password gets its link from a person in the upline. After the change all sessions and trusted devices end, the holder gets an e-mail, and 2FA stays on. Two-factor authentication (2FA): below (decision 124).

**Two-factor authentication (2FA)** (decision 124; the e-mail code, passkeys and TOTP deployed to production on 30.12.2026; the list of 2FA-only features: a later stage)

- Everyone can turn 2FA on and off in “My profile”. Turning it off has to be confirmed with the second factor.
- Methods to choose from once it is on: a code sent by e-mail (always to the login address), passkeys (several are possible) and a TOTP app (QR code and a text key). SMS is not used because of the cost.
- Login: password, then the second factor; the session is created only after both. A passkey also allows logging in without a password.
- One-time recovery codes and a “trust this device for 30 days” option.
- New recovery codes are shown once, with icons to copy them and to download a .txt file. “Next” works only after copying or downloading, and asks for confirmation before hiding the codes (“Go back” / “Continue”) (decision 133).
- Anyone who logs in with a password only sees a window after login recommending 2FA: it can be closed, or it leads to the profile settings. The note about unavailable features is shown only to people who have such features.
- Features available only with 2FA on: structure import, organizational mailing, blocking and unblocking accounts, changing roles and statuses, editing other people's data, resetting someone else's 2FA. The restriction is switched on only when all methods work in production. 2FA grants no permissions: the permission matrix still applies.
- The link to set a password does not bypass 2FA: with 2FA on, the second factor is required after the password is set.
- Resetting someone else's 2FA: the same people who can issue that person a link to set the password; an entry in the log and an e-mail to the account holder. The SuperAdministrator regains access with a script on the server.
- Passkeys are bound to the domain `dmbglobal.pl`.
- Passkeys (decision 126): added in the profile once 2FA is on and after confirming again, at most 10. A key that checks the person (Touch ID, PIN) signs in without e-mail and password; it can also confirm a sign-in after the password. Whoever has a key gets no e-mail code automatically, only on request. With a key and recovery codes the e-mail code can be turned off; removing the last key turns it back on. Turning 2FA off and resetting it removes the keys. The holder gets an e-mail when a key is added or removed and when the e-mail code is switched.
- Authenticator app (decision 127): one per account, added in the profile after a confirmation (QR code and text key), working only after a code from it is entered; it has a name of its own and is listed like a passkey (name, date added, last use), and the name is shown at sign-in too; to change the app, you remove it and add the new one (decision 130). A code works once, with 30 s of tolerance either way. The secret is stored encrypted with a key that is not in the database. Whoever has an app or a passkey gets no e-mail code automatically and can turn it off (with recovery codes). Turning 2FA off and resetting it removes the app.
- Trusted devices (decision 131): a list in the profile (browser and system, date added, validity date, which one is current); one or all can be removed, without a new confirmation. A removed device goes through the second step again. The IP address is not shown.
- Removed passkeys (decision 132): signing in with an unknown passkey has its own message; the app tells the browser about removed passkeys (at sign-in, on removal and when 2FA is turned off) and suggests deleting them in the password manager. The passkey button stays, because before signing in the account is unknown.
- Order of signing in (decision 128): in a browser where a passkey was used, the login page asks for it at once; after cancelling or choosing “Sign in with a password” there is the form. After the password: the code of the app, or the passkey without an app; then the e-mail code (sent on request), finally a recovery code. The browser remembers only that a passkey was used, nothing about the person.
- Code rules: valid for 10 minutes, re-sent after 60 s, at most 5 an hour, 5 tries per code and 10 wrong entries per account within 15 minutes. Turning 2FA on ends the other sessions; the account holder gets an e-mail when it is turned on, off or reset.

**Account administration**

- Changing and completing account data: the holder always edits their own data (also before activation). The first name, last name and phone of someone else's account are corrected by a Platinum in their own organization, an Administrator in their downline or the SuperAdministrator; the Partner number and country only by the SuperAdministrator (decision 85), and they too only within the organization's country group (decision 92). The e-mail address of someone else's account can be corrected only until the holder has set a password, by the same people as for the name and phone; a link to set the password sent earlier then stops working (decision 108).
- Consents for 30.11: a single acceptance of the terms and consents saved with a timestamp; the texts and versions of consents will come with the Consents module. The profile is complete when it has the first name, last name, phone and consents; the organization's Platinum gets a message about it (when it is the Platinum themselves or the Platinum is inactive, the SuperAdministrators do).
- Every active Partner sees themselves and their downline; the SuperAdministrator sees all organizations.
- An invitation is revoked by its author or the SuperAdministrator. A new invitation for an e-mail address revokes the same author's open invitations for that address (decision 118). No invitation is created for an address that already has an account (decision 119).
- Activating, blocking and unblocking an account, changing the role, changing the status and promoting to Platinum: only a Platinum in their own organization, an Administrator and the SuperAdministrator.
- A new account gets the General role; access to the materials of this role and the operational capabilities are turned on only by activation.

**Validation rule**: the sponsor must belong to the same Platinum structure as the direct Platinum. The application checks this when data is completed and rejects inconsistent numbers. A Customer has a care Partner, not a place in the structure (decisions 134 and 140). When a Customer becomes a Partner, they may name another sponsor, also from another Platinum structure. They then go where the new sponsor indicates, and the inviting Partner stays in their history. E-mails on the move follow the setting of decision 149; the Platinum is not notified.

With manual account creation the holder gets a notification asking them to set a password and give their WhatsApp number. Until then the account is marked "verification skipped", and the mark disappears once the data is confirmed.

**Promotions and separating the structure**

- A Platinum is the administrator of their organization: in it they assign roles, change statuses and promote to Platinum, only manually and without any suggestion logic in the application. They do not change their own role or status. People with higher pins do not act in other people's structures.
- An Administrator (flag) may do the same for all accounts in their downline of recommendation, wherever they are in the structure, but does not set the Administrator flag. The flag is set by the SuperAdministrator (anywhere) and by a Platinum (in their own organization, except themselves and another Platinum).
- The SuperAdministrator is created when the application is launched, creates the first accounts, assigns qualifications and the Administrator flag, and promotes Platinums.
- Promotion to Platinum, whoever grants it, moves that person's whole organization into its own schema in PostgreSQL (the direct Platinum follows from the schema and is not a separate account field). From that moment the new Platinum manages their organization themselves. The previous Platinum sees only an entry: who was promoted and when (a marker on the account, decision 87). The promoted person gets an e-mail, and unused registration links of inviters outside their branch expire. There is no data or summary of the detached organization.
- We do not foresee demoting a Platinum: the Platinum role cannot be lowered (the account can only be blocked).

**Changing the sponsor, removal from the structure, blocking an account**

- Changing the sponsor: any Partner may do it for their downline, whatever their role, provided they are an ancestor (or themselves) of both the person being moved and the new sponsor. The downline of the person being moved goes with them. The operation works only within one organization; the new sponsor cannot be the person being moved or belong to their downline. Roots of organizations (Platinums) are not moved this way. The account keeps the permanent "invited by" field, and the previous sponsor stays in the log. The new sponsor must be an active account; a SuperAdministrator may also move people under an account awaiting activation and import a structure under such an account (decision 110), and invite people with such an account as their sponsor (decision 112). The person moved, the new sponsor and the previous sponsor are notified by e-mail, each of them only if their account is active (decisions 86 and 111).
- Removal from the structure: the people sponsored by the removed person move to that person's sponsor. The account is marked as removed from the structure (date, by whom, sponsor at the moment of removal), blocked, and disappears from the tree and the lists; the row stays and the Partner number remains reserved. This is not deletion of the person's data (anonymization is a separate operation). One cannot remove oneself or the root of an organization. Removal may be done by a Platinum in their organization, an Administrator in their downline and the SuperAdministrator; restoring removed accounts is not part of version 1. Removal sends no messages (decision 86).
- Blocking an account (`DEACTIVATED` in the code, decision 106): a Platinum in their own organization, an Administrator and the SuperAdministrator may block and unblock. A blocked account cannot log in (sessions are server-side, so the cut-off is immediate), stays in the tree with its role, status and data, and its downline does not change. It drops out of organizational mailing, and its unused registration links expire. Unblocking does not require registration; role and status stay. Unblocking restores the state from before the block (decision 114): an account that was already activated comes back as active, and an account that never was activated comes back as pending activation and waits for the decision of an authorized person. An account without a completed profile always comes back as pending, so that the holder can log in and complete it (decision 106). The Platinum themselves (the root of the organization) are activated, blocked and unblocked by the SuperAdministrator or an Administrator in their upline (decision 95). A blocked Platinum: the organization keeps working and is managed by the Administrator and the SuperAdministrator; a Platinum higher in the line may change their role and status, but not block their account.

**The "Structure" view** (decision 157): one level at a time, that is, the selected person and their front line; by default the own account with its front line (with several trees, for a SuperAdministrator, their collapsed tops). Expanding a person in the list moves them to the top, and the breadcrumbs above the list lead back up. The table header states the level of the person on top, below the own account, and the width, that is, the number of people in their front line (only the width at level 0). The search covers the whole structure and shows the results as a tree.

## Area 3: Contacts

Agreed on 30–31.12.2026 (decisions 134–147). Built in two stages, with no fixed deadline.

**One record per person**

- Stage: **Contact** (left their data) → **Customer** (interested in products) or **Partner** (Partner number and a place in the structure).
- The Amway customer number is optional, with the country of issue. The Amway structure is only a model: moves within dMb Global need not be reflected there.
- Interests: any number of items from a list edited by the SuperAdministrator. At the start: myBodyID, Body Cleansing Program, Derma Architect, eSpring, Energy Program, Artistry, Nutrilite, Home. The Partner assigns them; the guest does not tick them in the form.
- Events: BOM, POM and QMRA with date and Partner, without notes.
- Only events that took place are recorded; they do not change the person's stage. The current care Partner adds them and corrects or deletes only their own entries (decisions 160 and 161).

**Adding a person** (every Partner with an active account, whatever their status). Before their first Contact a Partner accepts rules in the application: confidentiality and use of the data only for the cooperation (date and version are recorded). Items of the interest list are not deleted, only switched off.

- **Registration form**: first name, last name, e-mail, phone, "I am at least 18", information on data processing, consents. Works only online.
- Two ways on one screen: a **QR code** (guest's phone; a permanent code of the Partner that can be printed, revoked and regenerated) and **"Fill in on my phone"** in **guest mode**: the Partner's session is locked on the server, only the form is visible, and returning requires a passkey (Face ID, fingerprint, PIN) or the password.
- The record is created at once as **unconfirmed**. The e-mail is confirmed by clicking the link in the thank-you message; the phone is not verified. No marketing before confirmation.
- The confirmation link works for 30 days. Sending the same form again sends no further e-mail unless a new consent was added (decision 153).
- An Amway customer number can be entered only on a record with an e-mail address (decision 155).
- The notice after a quick entry with an e-mail contains a confirmation link; opening it confirms the address but is not a marketing consent (decision 156).
- There are no reminders to the person about missing consents: the Partner contacts them directly, preferably by phone or voice message (decision 158).
- The QR code and the form work only once the company details are filled in and the terms of use, the data processing notice and both marketing consent texts are published. When a person saved by a quick entry (e-mail not confirmed yet) fills in their caretaker's form with the same e-mail, we add only their consents and age confirmation, without overwriting data (decision 152).
- A **quick entry** is made by the Partner: first name and e-mail or phone, e.g. to send a meeting link. The data then serves only that meeting. The application sends an e-mail saying who holds the data, why, and how to delete it or complete the consents; with a phone only, the Partner gets a "Copy message" button for WhatsApp. The Partner sends the meeting link themselves, outside the application.

**Login of a Contact or Customer**: without a password, through a link sent by e-mail. They can change their data and consents, see the history and delete the account. No access to the repository or the structure. The link works for one hour (at most 3 requests in 15 minutes per address) and confirms the e-mail address. A new address takes over once the link sent to it is opened. The caretaker gets an in-app note, without a name, when a person deletes their data (decision 154).

**Recognition and change of the care Partner** ("whoever the person talks to is whom they work with")

- The same person is recognized by e-mail. A matching phone alone only gives a warning; entries are merged once an e-mail is given.
- An e-mail belonging to a Partner: the message "this person is already a Partner in dMb" and nothing changes. The mechanism applies only to Contacts and Customers.
- Before the transfer the new Partner sees only what they entered themselves.
- Only the person starts and carries out a change (decision 162): they fill in the new Partner's form and confirm the change with a link from an e-mail (valid for 30 days). A Partner proposes nothing and cannot force a transfer. Until then the new Partner only learns that the person is already in dMb, without the name of the current care Partner.
- After the confirmation the new care Partner sees the record and the event history without names, the previous one only first and last name and their own events. The consents of the new form are added. Another Partner's quick entry changes nothing. Everything is logged.
- **E-mails on a change of care Partner** (decision 149): in the setting "Who receives an e-mail when a Contact or Customer changes care Partner?" the SuperAdministrator ticks any of: Previous Partner (no by default), New Partner (yes by default), Contact / Customer (no by default). Whatever is ticked, the person gets the e-mail with the link confirming the change. Information inside the application (new and inherited Contacts, the trace at the previous Partner) is always there. Changes of the setting are logged. The setting also covers a Customer moving into the structure as a Partner.
- The care Partner may hand a Contact or Customer over to another Partner by naming their e-mail address; the recipient needs an active account and accepted rules (decision 163). The new care Partner gets an in-app note; e-mails follow the setting. The previous one has a list "Formerly in my care" with their own events.
- The care Partner may delete only an unconfirmed entry. A confirmed record is deleted by the person or the SuperAdministrator.
- When a care Partner's account is removed, their Contacts pass to their sponsor; the people are not notified, and the new care Partner is told that they inherited them. When the account is blocked they stay, and the Platinum may reassign them.

**Who sees the data**

| Who | What they see |
| --- | --- |
| Care Partner | full data, interests and all events (without the names of earlier Partners) |
| Previous care Partner | first and last name and only their own events, without current contact data |
| The person | their data and the whole history |
| SuperAdministrator | everything; every opening of a record is logged |
| Platinum | only when the care Partner is blocked: names of their Contacts, to reassign them |
| Everyone else (higher roles too) | nothing; they learn that a person is already in dMb when registering them |

Data of Contacts and Customers in the system log is visible only to the SuperAdministrator (decision 148). We do not delete log entries. We monitor the log's size and react when it grows a lot.

**QMRA**: a QMRA event has only the field "consent for the test – present" (with date and Partner). The application reminds the Partner of it. The test does not require marketing consents. We record nothing more about documents or health.

**A Customer becomes a Partner**: they get an Amway Partner number and a place in the structure (area 2). After registering with Amway they give their Partner number, the country (from the SLOS list) and the Partner number of the sponsor they finally chose; that sponsor, who gets a notification from Amway, can fill in the same data in the record. If it is someone other than the caretaker, the person disappears from the previous Partner's list; only a log entry or a notification remains, without saying to whom they went (decision 151). When the sponsor fills in the data, a registration link is created; the person becomes a Partner on registering.

**Stages**

1. Records, form with guest mode and QR code, quick entry, consents, confirmation and GDPR information, editable texts of the new messages.
2. Change of the care Partner, event history, editing of the remaining messages.

## Mailing

The contact data collected serves two kinds of mailings.

| Kind | Recipients | Basis |
| --- | --- | --- |
| Organizational mailing | Partners, taking roles into account | communication within the organization |
| Marketing mailing | Customers and Contacts | the marketing consents collected, separately for each channel |

Marketing mailing serves the third main goal of the application, e-marketing. For the 30.11 deadline the organizational mailing and the common foundation of mailings (notification queue and mail adapter) are included; marketing mailing (Contacts, Consents, sending) is moved to the next stage.

Mailings are handled by MailerSend. Mailings are sent by: a Platinum to their organization, and an Administrator and the SuperAdministrator to their reach. Blocked accounts do not receive organizational mailing, and neither do accounts pending activation (decision 88). The sender chooses the lowest role of the recipients (people with that role and higher receive it); the content is in Polish, with optional DE and EN versions. The mailing goes to the Partners within the sender's reach, without the Platinums of detached organizations.

**Message texts** (decision 146): the SuperAdministrator edits subject and paragraphs in PL, DE and EN in the application, without a new deployment; links and codes are protected against removal. A preview and a test send to oneself are available. This covers all system messages and those to Contacts; the built-in text can be restored, and security warnings are added by the application (decision 164).

## Data model (draft)

Shared data is in the main schema, and every Platinum structure has its own PostgreSQL schema. The structure tree is formed by Partner → sponsor links. The direct Platinum is common to the whole structure.

| Entity | Schema | Main fields |
| --- | --- | --- |
| Role | main | name, level in the hierarchy |
| Platinum (organization registry) | main | schema name, root (the Platinum's account), source schema (from which the organization was detached), who promoted, promotion date, the Platinum's sponsor at the moment of promotion; organizations founded with a Platinum link have no source schema. The declared number of the Platinum's sponsor (outside the organization) awaits resolution |
| Account (directory) | main | e-mail, date of e-mail verification (decision 116), password (hash), organization schema, SuperAdministrator, language, Partner number and country (unique together when a number exists; empty for an Administrator without a number, decision 97) |
| Import waiting room | main | organization, anchor and importer, Partner number and country, first and last name, phone, reason (no e-mail / e-mail used), the sponsor from the file, stand-in sponsor, date used or discarded (decision 101) |
| Pending placement | main | organization, account, number and country of the sponsor it is to go under after that sponsor registers (decision 101) |
| Two-factor authentication | main | account, methods (e-mail, passkeys: identifier and public key, TOTP: encrypted secret), hashes of recovery codes, trusted devices, failed attempts (decision 124) |
| Password reset token | main | token hash, account, validity, use, revocation (decision 125) |
| Session | main | token hash, account, validity, revocation |
| Outbox (notifications) | main | message type, recipient, language, template data (deleted after sending), state, attempts, mailing |
| Organizational mailing | main | sender, lowest role of recipients, subject and content (PL and optionally DE and EN), number of recipients |
| Invitation (link) | main | inviter, sponsor, organization schema, kind (Platinum / Partner), recipient (e-mail or phone), expiry (72 h), use (expires as soon as the account is saved) |
| Partner | Platinum | first name, last name, e-mail, phone (WhatsApp), Partner number, country of the number, sponsor, invited by (permanent), role, status (Operative, Non-operative, LeaderClub, GoMagic, DiamondSchool), account state (pending activation / active / blocked), profile completed (date), consents accepted (date), removed from the structure (date, by whom, sponsor at the moment of removal), title (pin, only for a Platinum), verification (done / skipped by an Administrator), social media profile addresses (decision 159) |
| Role history | Platinum | Partner, role, date, assigned by |
| Material | main | type, minimum role; language versions: language, title, file |
| Contact (person record) | main | first name, last name, e-mail, phone, stage (Contact, Customer, Partner), care Partner, e-mail confirmation (date), Amway customer number and country (optional), interests, social media profile addresses (decision 159) |
| Event | main | Contact, kind (BOM, POM, QMRA), date, Partner; for QMRA "consent for the test – present" |
| Interest (catalog) | main | name, active |
| Change of care Partner | main | Contact, previous and new Partner, way (confirmation by the person, hand-over, inheritance), date |
| Message and regulation text | main | kind, language, version, subject and content, who changed it and when |
| System log | main | every operation in the application: who, when, what they did, on which object, value before and after, IP address, browser and system (User-Agent header) |
| Consent | main | Contact, consent type, text version, date, channel, withdrawal |
| Product / solution | main | name, area (e.g. wellbeing), whether it requires a declaration or consents, active; open catalog, e.g. QMRA, MyBODY.ID |

Contacts are shared across the whole of DMB and live in the main schema, so that the application recognizes a person also between organizations. Who sees the data is decided by care, not by structure.

## Consents, GDPR and health data

The application does not store health data. For a QMRA test only the field "consent for the test – present" remains, with date and Partner (decision 144). The results of the MyBODY.ID test go directly to the person.

- **Data controller**: the company that owns the application, not the individual Partners. Its name, address and data protection e-mail are filled in by the SuperAdministrator in the application; without them we do not start registering real people.
- **Information on data processing** is already in the form and then in the e-mail: who the controller is, what the data is for, how to correct and delete it, and that the care Partner within dMb Global may change.
- **Marketing consents** are separate and voluntary: (1) e-mail messages from the company (dMb Global), (2) contact from the care Partner by phone and WhatsApp. Each has a date, a channel and a text version and can be withdrawn.
- **Regulations and consent texts** are edited by the SuperAdministrator in the application; every change creates a new version, and with a consent we record the accepted one. A version needs its text in every language of the application; the Partner rules for working with contacts are edited the same way. Working drafts: `docs/en/projekty-tresci-zgod-en.md`.
- **Age**: 18 and over only.
- **Retention**: unconfirmed entries are deleted after 30 days (the Partner gets a reminder a week earlier). After 3 years without events or logins we ask the person whether they want to stay; without an answer we anonymize.

**Personal data in the log** (decision 150): data of Contacts and Customers (the guest's IP address too) is written to the log encrypted, with a separate key for each person. Anonymization destroys the key: the entries stay but cannot be read.

**Request to delete data**: the person's data is irreversibly anonymized everywhere (account, Contacts, "before and after" values and IP addresses in the log), and the log records stay. The history of events remains, but it is no longer possible to tell whom it concerned.

**Backups** (decision 90): a manual database dump (schemas `app`, `drizzle`, `org_*`) to a zip in `backend/_backup/`, outside Git. The backup contains personal data, so it stays on the owner's local disk; after anonymization on request, older backups still contain the data, so after restoring a backup the anonymization has to be repeated, and old backups are deleted according to retention (open question).

Before deployment these arrangements should be confirmed with a lawyer.

## Open questions

- [ ] Materials added by an Administrator: visible in the whole application (according to the minimum role), or only in their downline?
- [ ] Reach of the recipients of marketing mailing (Contacts and Customers are shared across structures): whom may a Platinum invite, and whom an Administrator?
- [ ] E-mail verification by a confirmation link before marketing mailings (consents without address verification are legally fragile); to be confirmed with a lawyer.
- [x] MailerSend plan: paid Hobby plan since 14.12.2026 (limit of 10,000 messages, API: 120 sends per minute; decision 102).
- [ ] Should the number of the Platinum's sponsor have its own country field (by default the account holder's country)?
- [ ] Phone verification channel (SMS or WhatsApp): chosen during development, according to the availability and price of the services.
- [ ] Retention and deletion of database backups after a request to delete data (decision 90).
- [ ] With a lawyer: anonymization on a request to delete data, keeping the log without deletion, the texts of the data information and consents.
- [ ] With a lawyer: may an account be created from the data of an Amway export (e-mail, phone) before the person's consent, and may they be sent an e-mail with a link (decision 96); the export carries an Amway confidentiality clause.

All earlier questions are resolved; the history of decisions is in `docs/en/ustalenia-i-kontekst-en.md`.
