> Translation of `docs/pl/funkcjonalnosci-2026-10-30.md`. The Polish version is binding.

## Features 2026-11-30 | dMb Project 2027

1. Definitions
	1. **Partner** - a person with the status of Amway Business Owner / Amway Member Plus (Stały Klient Plus), holding a number: ABO# (EN), Numer PA (PL), Geschäftspartnernummer (DE/AT)
	2. **Customer** - a person with the status of Amway Customer, holding a Customer Number (EN), Numer Klienta (PL)
	3. **Contact** - a person informed about the business opportunities (*Business Opportunity Meeting* - BOM) or product opportunities (*Product Opportunity Meeting* - POM) of dMb/Amway, who is neither a *Customer* nor a *Partner*
	4. **Role** - describes the level of access to information and educational resources. Predefined roles:
		1. **General** - the role assigned automatically when the account is created
		2. **Foundation**
		3. **Builder**
		4. **Silver**
		5. **Platinum** - when the account holder is promoted to the *Platinum* role, their whole organization is separated into its own area and shielded from viewing by other users in the upline of sponsorship
		6. **Administrator** - may act only within one organization (accounts in their downline of recommendation)
		7. **SuperAdministrator**
	5.  **Status** - additional information about the account holder, updated by a user with the Platinum role (the first such person in the upline of sponsorship - the "direct Platinum")
		1. **Operative**
		2. **Non-operative**
		3. **LeaderClub**
		4. **GoMagic**
		5. **DiamondSchool**

2. Features
	1. **Creating accounts - methods**:
		1. **Creating an account manually**
			1. Login - the account holder's e-mail
			2. Sending a notification about the new account, asking the holder to:
				1. Set a password
				2. Give the phone number used in WhatsApp
			3. Assigning the right role (only the *Platinum* role within its own organization, *Administrator* and *SuperAdministrator*) - after receiving the message that the account was activated (all required information given and consents granted)
		2. **Creating an account through an e-mail invitation** with an invitation link
			1. Generating a message with the invitation link - requires knowing the e-mail address
			2. Sending an e-mail with the invitation and a link to the registration form - information required in the form:
				1. Account password
				2. E-mail address
				3. Phone number used in WhatsApp
			3. Assigning the right role (only the *Platinum* role within its own organization, *Administrator* and *SuperAdministrator*) - after receiving the message that the account was activated (all required information given and consents granted)
		3. **Creating an account by passing on a link / QR code** to the invitation form
			1. Generating a message with the invitation link - requires knowing the phone number used in WhatsApp
			2. Passing on the message with the invitation and a link / QR code to the registration form - information required in the form:
				1. Account password
				2. E-mail address
				3. Phone number used in WhatsApp
			3. Assigning the right role (only the *Platinum* role within its own organization, *Administrator* and *SuperAdministrator*) - after receiving the message that the account was activated (all required information given and consents granted)
	2. **Account administration**
		1. Changing and completing account data
		2. Activating / deactivating an account (only the *Platinum* role within its own organization, *Administrator* and *SuperAdministrator*)
		3. Changing the role (only the *Platinum* role within its own organization, *Administrator* and *SuperAdministrator*)
		4. Changing the status (only the *Platinum* role within its own organization, *Administrator* and *SuperAdministrator*)
		5. Promoting to the *Platinum* role (only the *Platinum* role within its own organization, *Administrator* and *SuperAdministrator*)
	3. **Organizational mailing** - using the collected contact data for communication within the organization, taking roles into account (recipients: *Partners*)
	4. **Marketing mailing** - using the collected contact data and consents for marketing communication (recipients: *Customers* and *Contacts*)
	
3. Access to features by role:
	1. *SuperAdministrator* role
		1. Account created when the application is launched
		2. May create user accounts
		3. Assigns/changes any role except *SuperAdministrator* for users
		4. Creates the first user account(s)
		5. Cannot change their own role
	2. *Administrator* role
		1. Cannot give anyone the *SuperAdministrator* role
		2. Cannot change their own role
		3. May create user accounts
		4. Assigns/changes any role except *SuperAdministrator* and *Administrator* for users
	3. Roles: *General*, *Foundation*, *Builder*, *Silver*
		1. Cannot change roles
		2. May create user accounts within their own organization
	4. *Platinum* role
		1. May promote members of their own organization to the *Platinum* role
		2. May change the *roles* of members of their own organization
		3. May change the *status* of members of their own organization
		4. Cannot change their own *role*
		5. Cannot change their own *status*
