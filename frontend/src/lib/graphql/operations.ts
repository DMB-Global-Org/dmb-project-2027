export const ACCOUNT_FIELDS = `id email emailVerified firstName lastName phone partnerNumber partnerCountry
  socialLinks { tiktok x instagram facebook linkedin }
  role isAdministrator status state profileCompleted recommenderId isOrgRoot detachedOrg promotedAt promotedBy removed allowedActions assignableRoles
  canReceiveImport partnerCountries awaitingSetup setupLinkSentAt setupLinkExpiresAt`;

const PERSON = "id firstName lastName partnerNumber partnerCountry email phone canOpen";
export const RECOMMENDER_FIELDS = `recommender { ${PERSON} } platinum { ${PERSON} }`;

export const VIEWER_QUERY = "query { viewer { id email role isAdministrator isSuperAdmin state locale mfaEnabled } guestLocked }";
export const STRUCTURE_QUERY = `query { structure { depth account { ${ACCOUNT_FIELDS} } } }`;
export const MY_PROFILE_QUERY = `query { myProfile { id email emailVerified firstName lastName phone
  socialLinks { tiktok x instagram facebook linkedin }
  partnerNumber partnerCountry state profileCompletedAt consentsAcceptedAt ${RECOMMENDER_FIELDS} } }`;
export const MY_INVITATIONS_QUERY = `query { myInvitations { id kind recipientEmail
  recipientPhone locale createdAt expiresAt status } }`;
export const INVITATION_PREVIEW_QUERY = `query ($token: String!) {
  invitation(token: $token) { kind recipientEmail recipientPhone locale expiresAt
    partnerCountries lockedPartnerNumber lockedPartnerCountry prefillPartnerNumber prefillPartnerCountry } }`;

export const SIGN_IN_MUTATION = `mutation ($email: String!, $password: String!) {
  signIn(email: $email, password: $password) {
    viewer { id mfaEnabled } challenge { token codeSent passkey totp totpName emailAllowed resendAt } } }`;

// Two-factor authentication (decision 124).
// The second factor is either `code` or `passkey` (decision 126).
export const VERIFY_SECOND_FACTOR_MUTATION = `mutation ($token: String!, $code: String, $passkey: PasskeyProofInput, $totp: String, $trustDevice: Boolean!) {
  verifySecondFactor(token: $token, code: $code, passkey: $passkey, totp: $totp, trustDevice: $trustDevice) { id } }`;
export const RESEND_SECOND_FACTOR_MUTATION = `mutation ($token: String!) {
  resendSecondFactorCode(token: $token) { token codeSent passkey totp totpName emailAllowed resendAt } }`;
export const SECOND_FACTOR_SETTINGS_QUERY = `query { secondFactorSettings {
  enabled enabledAt recoveryCodesLeft trustedDevices thisDeviceTrusted emailCodeEnabled
  passkeyRpId passkeys { id name createdAt lastUsedAt backedUp credentialId }
  totpAvailable totpApp { name addedAt lastUsedAt }
  trustedDeviceList { id browser system addedAt expiresAt current } } }`;
export const FORGET_TRUSTED_DEVICE_MUTATION = `mutation ($id: ID!) { forgetTrustedDevice(id: $id) }`;
export const START_ENABLE_SECOND_FACTOR_MUTATION = `mutation ($password: String!) {
  startEnableSecondFactor(password: $password) { token codeSent passkey totp totpName emailAllowed resendAt } }`;
export const ENABLE_SECOND_FACTOR_MUTATION = `mutation ($token: String!, $code: String!) {
  enableSecondFactor(token: $token, code: $code) }`;
export const START_SECOND_FACTOR_CHANGE_MUTATION = `mutation ($password: String!) {
  startSecondFactorChange(password: $password) { token codeSent passkey totp totpName emailAllowed resendAt } }`;
export const DISABLE_SECOND_FACTOR_MUTATION = `mutation ($token: String!, $code: String, $passkey: PasskeyProofInput, $totp: String) {
  disableSecondFactor(token: $token, code: $code, passkey: $passkey, totp: $totp) }`;
export const REGENERATE_RECOVERY_CODES_MUTATION = `mutation ($token: String!, $code: String, $passkey: PasskeyProofInput, $totp: String) {
  regenerateRecoveryCodes(token: $token, code: $code, passkey: $passkey, totp: $totp) }`;
export const FORGET_TRUSTED_DEVICES_MUTATION = "mutation { forgetTrustedDevices }";
export const SECOND_FACTOR_PASSKEY_OPTIONS_MUTATION = `mutation ($token: String!) {
  secondFactorPasskeyOptions(token: $token) { token options } }`;
export const START_PASSKEY_LOGIN_MUTATION = "mutation { startPasskeyLogin { token options } }";
export const FINISH_PASSKEY_LOGIN_MUTATION = `mutation ($passkey: PasskeyProofInput!) {
  finishPasskeyLogin(passkey: $passkey) { id } }`;
export const START_PASSKEY_REGISTRATION_MUTATION = `mutation ($token: String!, $code: String, $passkey: PasskeyProofInput, $totp: String) {
  startPasskeyRegistration(token: $token, code: $code, passkey: $passkey, totp: $totp) { token options } }`;
export const ADD_PASSKEY_MUTATION = `mutation ($passkey: PasskeyProofInput!, $name: String!) {
  addPasskey(passkey: $passkey, name: $name) }`;
export const REMOVE_PASSKEY_MUTATION = `mutation ($token: String!, $id: ID!, $code: String, $passkey: PasskeyProofInput, $totp: String) {
  removePasskey(token: $token, id: $id, code: $code, passkey: $passkey, totp: $totp) }`;
export const START_TOTP_SETUP_MUTATION = `mutation ($token: String!, $code: String, $passkey: PasskeyProofInput, $totp: String) {
  startTotpSetup(token: $token, code: $code, passkey: $passkey, totp: $totp) { secret qrCode } }`;
export const CONFIRM_TOTP_MUTATION = `mutation ($code: String!, $name: String!) { confirmTotp(code: $code, name: $name) }`;
export const REMOVE_TOTP_MUTATION = `mutation ($token: String!, $code: String, $passkey: PasskeyProofInput, $totp: String) {
  removeTotp(token: $token, code: $code, passkey: $passkey, totp: $totp) }`;
export const SET_EMAIL_CODE_MUTATION = `mutation ($token: String!, $enabled: Boolean!, $code: String, $passkey: PasskeyProofInput, $totp: String) {
  setSecondFactorEmailCode(token: $token, enabled: $enabled, code: $code, passkey: $passkey, totp: $totp) }`;
export const RESET_SECOND_FACTOR_MUTATION = `mutation ($id: ID!) { resetSecondFactor(id: $id) { id } }`;
// "I forgot my password" (decision 125).
export const REQUEST_PASSWORD_RESET_MUTATION = `mutation ($email: String!) {
  requestPasswordReset(email: $email) }`;
export const PASSWORD_RESET_QUERY = `query ($token: String!) {
  passwordReset(token: $token) { email } }`;
export const RESET_PASSWORD_MUTATION = `mutation ($token: String!, $password: String!, $passwordConfirmation: String!) {
  resetPassword(token: $token, password: $password, passwordConfirmation: $passwordConfirmation) }`;
export const LOGOUT_MUTATION = "mutation { logout }";
export const REGISTER_MUTATION = `mutation ($input: RegisterInput!) {
  register(input: $input) { id } }`;
export const UPDATE_PROFILE_MUTATION = `mutation ($input: UpdateProfileInput!) {
  updateMyProfile(input: $input) { id } }`;
export const CREATE_INVITATION_MUTATION = `mutation ($input: CreateInvitationInput!) {
  createInvitation(input: $input) { url invitation { id } } }`;
export const REVOKE_INVITATION_MUTATION = `mutation ($id: ID!) {
  revokeInvitation(id: $id) { id } }`;

export const ACCOUNT_QUERY = `query ($id: ID!) { account(id: $id) { ${ACCOUNT_FIELDS} ${RECOMMENDER_FIELDS} } }`;
export const CANDIDATES_QUERY = `query ($id: ID!) {
  recommenderCandidates(id: $id) { id email firstName lastName partnerNumber partnerCountry depth } }`;
export const ACTIVATE_MUTATION = "mutation ($id: ID!) { activateAccount(id: $id) { id } }";
export const DEACTIVATE_MUTATION = "mutation ($id: ID!) { deactivateAccount(id: $id) { id } }";
export const SET_ADMINISTRATOR_MUTATION = `mutation ($id: ID!, $value: Boolean!) {
  setAccountAdministrator(id: $id, value: $value) { id } }`;
export const CHANGE_ROLE_MUTATION = `mutation ($id: ID!, $role: Role!) {
  changeAccountRole(id: $id, role: $role) { id } }`;
export const CHANGE_STATUS_MUTATION = `mutation ($id: ID!, $status: PartnerStatus!) {
  changeAccountStatus(id: $id, status: $status) { id } }`;
export const UPDATE_ACCOUNT_DATA_MUTATION = `mutation ($id: ID!, $input: UpdateAccountDataInput!) {
  updateAccountData(id: $id, input: $input) { id } }`;
export const UPDATE_PARTNER_NUMBER_MUTATION = `mutation ($id: ID!, $input: PartnerNumberInput!) {
  updatePartnerNumber(id: $id, input: $input) { id } }`;
export const CHANGE_RECOMMENDER_MUTATION = `mutation ($id: ID!, $recommenderId: ID!) {
  changeAccountRecommender(id: $id, recommenderId: $recommenderId) { id } }`;
export const REMOVE_ACCOUNT_MUTATION =
  "mutation ($id: ID!) { removeAccountFromStructure(id: $id) }";
export const PROMOTE_MUTATION = "mutation ($id: ID!) { promoteAccount(id: $id) { id } }";
export const MY_MAILINGS_QUERY = `query { myMailings { id subject minRole recipientCount createdAt pending sent failed } }`;
export const MAILING_AUDIENCE_QUERY = `query ($minRole: Role) { mailingAudience(minRole: $minRole) }`;
export const SEND_MAILING_MUTATION = `mutation ($input: SendOrgMailingInput!) {
  sendOrgMailing(input: $input) { id recipientCount } }`;

// Import of an Amway structure export and the link to set a password (decision 96).
const IMPORT_FIELDS = `rows { line partnerNumber sponsorNumber country countryName firstName
  lastName email phone skip waiting placement recommenderNumber recommenderId } created skipped
  waiting`;
export const IMPORT_PREVIEW_QUERY = `query ($csv: String!, $anchorId: ID!) {
  previewStructureImport(csv: $csv, anchorId: $anchorId) { ${IMPORT_FIELDS} } }`;
export const IMPORT_RUN_MUTATION = `mutation ($csv: String!, $anchorId: ID!) {
  runStructureImport(csv: $csv, anchorId: $anchorId) { ${IMPORT_FIELDS} } }`;
// The waiting room of the import (decision 101).
export const IMPORT_WAITING_QUERY = `query { importWaiting { id firstName lastName partnerNumber
  partnerCountry phone reason createdAt } }`;
export const INVITE_WAITING_MUTATION = `mutation ($id: ID!) {
  inviteWaiting(id: $id) { url expiresAt } }`;
export const SET_WAITING_EMAIL_MUTATION = `mutation ($id: ID!, $email: String!) {
  setWaitingEmail(id: $id, email: $email) }`;
export const CHANGE_ACCOUNT_EMAIL_MUTATION = `mutation ($id: ID!, $email: String!) {
  changeAccountEmail(id: $id, email: $email) { id } }`;
export const DISCARD_WAITING_MUTATION = `mutation ($id: ID!) { discardWaiting(id: $id) }`;
export const SEND_SETUP_LINKS_MUTATION = `mutation ($ids: [ID!]!) {
  sendAccountSetupLinks(ids: $ids) { id } }`;
export const ACCOUNT_SETUP_QUERY = `query ($token: String!) {
  accountSetup(token: $token) { email expiresAt } }`;
export const SEND_SETUP_EMAIL_CODE_MUTATION = `mutation ($input: SendEmailCodeInput!) {
  sendSetupEmailCode(input: $input) { expiresAt resendAt } }`;
export const CONFIRM_SETUP_EMAIL_CODE_MUTATION = `mutation ($input: ConfirmEmailCodeInput!) {
  confirmSetupEmailCode(input: $input) }`;
export const SEND_REGISTRATION_EMAIL_CODE_MUTATION = `mutation ($input: SendEmailCodeInput!) {
  sendRegistrationEmailCode(input: $input) { expiresAt resendAt } }`;
export const CONFIRM_REGISTRATION_EMAIL_CODE_MUTATION = `mutation ($input: ConfirmEmailCodeInput!) {
  confirmRegistrationEmailCode(input: $input) }`;
export const COMPLETE_SETUP_MUTATION = `mutation ($input: CompleteAccountSetupInput!) {
  completeAccountSetup(input: $input) { id } }`;
// Settings of contacts and customers (SuperAdministrator).
export const CONTACT_SETTINGS_QUERY = `query { contactSettings {
  controller { name street postalCode city country registryNumber email phone }
  consentTexts { id kind version createdAt content { locale text } }
  interests { id name active } caretakerEmails { previous next person } missing } }`;
export const SAVE_CARETAKER_EMAILS_MUTATION = `mutation ($previous: Boolean!, $next: Boolean!, $person: Boolean!) {
  saveCaretakerEmails(previous: $previous, next: $next, person: $person) }`;
export const SAVE_DATA_CONTROLLER_MUTATION = `mutation ($input: DataControllerInput!) {
  saveDataController(input: $input) }`;
export const PUBLISH_CONSENT_TEXT_MUTATION = `mutation ($kind: String!, $content: [LocalizedTextInput!]!) {
  publishConsentText(kind: $kind, content: $content) { version } }`;
export const SAVE_INTEREST_MUTATION = `mutation ($id: ID, $name: String!, $active: Boolean!) {
  saveInterest(id: $id, name: $name, active: $active) { id } }`;
// Contacts and customers: the care Partner's records.
const CONTACT_FIELDS = `id firstName lastName email phone socialLinks { tiktok x instagram facebook linkedin } locale stage amwayCustomerNumber
  amwayCustomerCountry confirmed deletionInDays inherited createdAt interestIds caretakerName`;
export const CONTACTS_QUERY = `query { contactsOverview { countries canCreate ready rulesPublished
  departures { id name createdAt events { kind happenedOn } }
  former { id name events { kind happenedOn } } formNotices { id kind name createdAt }
  rulesToAccept { id kind version createdAt content { locale text } }
  interests { id name active } contacts { ${CONTACT_FIELDS} } } }`;
export const OPEN_CONTACT_MUTATION = `mutation ($id: ID!) { openContact(id: $id) {
  infoMessage consents { kind version givenAt withdrawn }
  events { id kind happenedOn testConsent partnerName canChange } canAddEvent canHandOver canDelete canInvite partnerCountries contact { ${CONTACT_FIELDS} } } }`;
export const ACCEPT_PARTNER_RULES_MUTATION = `mutation ($textId: ID!) {
  acceptPartnerRules(textId: $textId) }`;
export const CREATE_CONTACT_MUTATION = `mutation ($input: ContactInput!) {
  createContact(input: $input) { id } }`;
export const UPDATE_CONTACT_MUTATION = `mutation ($id: ID!, $input: ContactInput!) {
  updateContact(id: $id, input: $input) { id } }`;
export const ADD_CONTACT_EVENT_MUTATION = `mutation ($contactId: ID!, $input: ContactEventInput!) {
  addContactEvent(contactId: $contactId, input: $input) }`;
export const UPDATE_CONTACT_EVENT_MUTATION = `mutation ($id: ID!, $input: ContactEventInput!) {
  updateContactEvent(id: $id, input: $input) }`;
export const DELETE_CONTACT_EVENT_MUTATION = `mutation ($id: ID!) { deleteContactEvent(id: $id) }`;
export const HANDOVER_RECIPIENT_QUERY = `query ($contactId: ID!, $email: String!) {
  handoverRecipient(contactId: $contactId, email: $email) { id name } }`;
export const HAND_OVER_CONTACT_MUTATION = `mutation ($contactId: ID!, $email: String!) {
  handOverContact(contactId: $contactId, email: $email) }`;
export const REASSIGNABLE_CONTACTS_QUERY = `query ($accountId: ID!) {
  reassignableContacts(accountId: $accountId) {
    contacts { id name } recipients { id name } } }`;
export const REASSIGN_CONTACTS_MUTATION = `mutation ($accountId: ID!, $contactIds: [ID!]!, $recipientId: ID!) {
  reassignContacts(accountId: $accountId, contactIds: $contactIds, recipientId: $recipientId) }`;
export const DELETE_CONTACT_MUTATION = `mutation ($id: ID!) { deleteContact(id: $id) }`;
export const INVITE_CONTACT_MUTATION = `mutation ($id: ID!, $partnerNumber: String!, $partnerCountry: String!) {
  inviteContact(id: $id, partnerNumber: $partnerNumber, partnerCountry: $partnerCountry) }`;
export const DISMISS_DEPARTURE_MUTATION = `mutation ($id: ID!) { dismissContactDeparture(id: $id) }`;
// The public form behind a Partner's QR code.
export const CONTACT_FORM_QUERY = `query ($code: String!) { contactForm(code: $code) { partnerName
  controller { name street postalCode city country registryNumber email phone }
  texts { id kind version createdAt content { locale text } } } }`;
export const SUBMIT_CONTACT_FORM_MUTATION = `mutation ($input: ContactFormInput!) {
  submitContactForm(input: $input) }`;
export const MY_CONTACT_FORM_QUERY = `query { myContactForm { blocked url qrCode } }`;
export const RENEW_CONTACT_FORM_MUTATION = `mutation { renewContactForm { url } }`;
export const REVOKE_CONTACT_FORM_MUTATION = `mutation { revokeContactForm }`;
export const DISMISS_FORM_NOTICE_MUTATION = `mutation ($id: ID!) { dismissContactFormNotice(id: $id) }`;

// Guest mode (decision 136): the Partner's phone in somebody else's hands.
export const START_GUEST_MODE_MUTATION = "mutation { startGuestMode }";
export const GUEST_MODE_QUERY = `query { guestMode { passkey form { partnerName
  controller { name street postalCode city country registryNumber email phone }
  texts { id kind version createdAt content { locale text } } } } }`;
export const SUBMIT_GUEST_FORM_MUTATION = `mutation ($input: GuestFormInput!) {
  submitGuestForm(input: $input) }`;
export const START_GUEST_PASSKEY_UNLOCK_MUTATION =
  "mutation { startGuestPasskeyUnlock { token options } }";
export const UNLOCK_GUEST_MODE_MUTATION = `mutation ($password: String, $passkey: PasskeyProofInput) {
  unlockGuestMode(password: $password, passkey: $passkey) }`;
export const END_GUEST_SESSION_MUTATION = "mutation { endGuestSession }";

// E-mails to contacts (decision 146) and the link that confirms an address.
export const MESSAGE_TEXTS_QUERY = `query { messageTexts { kind version createdAt
  placeholders required content { locale subject body } } }`;
export const SAVE_MESSAGE_MUTATION = `mutation ($kind: String!, $content: [MessageInput!]!) {
  saveMessageText(kind: $kind, content: $content) { version } }`;
export const RESET_MESSAGE_MUTATION = `mutation ($kind: String!) {
  resetMessageText(kind: $kind) { version } }`;
export const PREVIEW_MESSAGE_QUERY = `query ($kind: String!, $message: MessageInput!) {
  previewMessageText(kind: $kind, message: $message) { subject text } }`;
export const SEND_TEST_MESSAGE_MUTATION = `mutation ($kind: String!, $message: MessageInput!) {
  sendTestMessage(kind: $kind, message: $message) }`;
export const CARETAKER_CHANGE_QUERY = `query ($token: String!) {
  caretakerChange(token: $token) { partnerName } }`;
export const ACCEPT_CARETAKER_CHANGE_MUTATION = `mutation ($token: String!) {
  acceptCaretakerChange(token: $token) }`;
export const CONFIRM_CONTACT_EMAIL_MUTATION = `mutation ($token: String!) {
  confirmContactEmail(token: $token) }`;

// Contacts and customers looking after their own record, without a password.
export const REQUEST_MY_DATA_LINK_MUTATION = `mutation ($email: String!) {
  requestMyDataLink(email: $email) }`;
const MY_DATA_FIELDS = `firstName lastName email phone locale partnerName needsAcceptance
  consents { kind textId given } events { kind happenedOn testConsent partnerName }`;
export const OPEN_MY_DATA_MUTATION = `mutation ($token: String!) {
  openMyData(token: $token) { ${MY_DATA_FIELDS} } }`;
export const UPDATE_MY_DATA_MUTATION = `mutation ($token: String!, $input: MyDataInput!) {
  updateMyData(token: $token, input: $input) }`;
export const SET_MY_CONSENT_MUTATION = `mutation ($token: String!, $kind: String!, $given: Boolean!, $accepted: Boolean!) {
  setMyConsent(token: $token, kind: $kind, given: $given, accepted: $accepted) { ${MY_DATA_FIELDS} } }`;
export const DELETE_MY_DATA_MUTATION = `mutation ($token: String!) { deleteMyData(token: $token) }`;
export const MY_DATA_TEXTS_QUERY = `query { myDataTexts { partnerName
  controller { name street postalCode city country registryNumber email phone }
  texts { id kind version createdAt content { locale text } } } }`;
