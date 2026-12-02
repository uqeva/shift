import { randomUUID } from 'node:crypto';

import type { Page } from '@playwright/test';

import type { LoginPage } from '../../pages/login.page.ts';
import { addDays } from '../../utils/dates.ts';
import { removeSignupAccount as removeSignup } from '../../utils/database-helper.ts';
import { fill, hr, plural } from '../../utils/i18n.ts';
import { expect, test } from '../../utils/custom-fixtures.ts';

/**
 * Story 19.2 (UX-DR62–64, AD-21, AD-22), and story 19.3 (UX-DR66, AD-23, C8):
 * the signup screens and step 1 of `/postavljanje` on the local
 * stack, whose door is open (`config.toml`, `seed.sql`) and whose dev server
 * is built with `VITE_SIGNUP_ENABLED=true` (`scripts/ci/write-local-env.mjs`).
 *
 * Signed out throughout. One real signup is sent, to a fresh address the mail
 * catcher receives; everything else is refused on the page, with no request,
 * or presses a link that was never issued. Written unrun: CI is its first run.
 */

test('bare Prijava offers signing up for yourself, and an organization’s own link never does', async ({ page, loginPage, fixture }) => {
  await loginPage.goto();
  await expect(loginPage.registerLink).toBeVisible();

  await page.goto(`/prijava/${fixture.slug}`);
  await expect(loginPage.usernameInput).toBeVisible();
  await expect(loginPage.registerLink).toHaveCount(0);
});

test('an address in the member form dims the organization and signs in by email alone', async ({ loginPage }) => {
  await loginPage.goto();
  // Story 22.7: the member form still takes an address, behind its segment.
  await loginPage.chooseMemberForm();
  await expect(loginPage.organizationInput).toHaveAttribute('placeholder', hr.auth.organization.placeholder);

  await loginPage.usernameInput.fill('ana@example.com');
  await expect(loginPage.organizationInput).toHaveAttribute('aria-disabled', 'true');
  await expect(loginPage.emailOrganizationHint).toHaveText(hr.signup.signIn.organizationHint);

  await loginPage.passwordInput.fill(`wrong-${randomUUID()}`);
  await loginPage.submitButton.click();
  await expect(loginPage.alert).toHaveText(hr.signup.signIn.error);
});

test('Zaboravljena lozinka? on the personal form offers the email path, and not the administrator’s text', async ({ page, loginPage }) => {
  await loginPage.goto();
  await loginPage.forgotButton.click();

  // Story 22.7: the panel answers for the form on screen.
  await expect(loginPage.forgotPanel).toContainText(hr.signup.forgot.emailBody);
  await expect(loginPage.forgotPanel).not.toContainText(hr.auth.forgot.body);
  await loginPage.recoverByEmailLink.click();
  await expect(page).toHaveURL('/zaboravljena-lozinka');
  await expect(loginPage.heading(hr.signup.recover.heading)).toBeVisible();

  await loginPage.signupEmailInput.fill('ivan.maric');
  await loginPage.recoverButton.click();
  await expect(loginPage.alert).toHaveText(hr.signup.recover.error.address);
});

test('Registracija refuses a malformed address and a short password on the page, keeping both', async ({ page, loginPage }) => {
  await page.goto('/registracija');
  await expect(loginPage.heading(hr.signup.heading)).toBeVisible();
  await expect(loginPage.memberCallout).toBeVisible();
  // Story 22.5 (UX-DR89, O2): the sentence under the form links the public
  // page's terms and privacy notice (VITE_LEGAL_BASE_URL, a placeholder
  // here), each in a new tab with no opener.
  const legal = loginPage.signupLegal;
  await expect(legal).toContainText(hr.signup.legal.accept);
  for (const [label, path] of [
    [hr.signup.legal.terms, '/uvjeti-koristenja'],
    [hr.signup.legal.privacy, '/privatnost'],
  ] as const) {
    const link = legal.getByRole('link', { name: `${label} ${hr.signup.legal.newTab}` });
    await expect(link).toHaveAttribute('href', `https://example.invalid${path}`);
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  }

  await loginPage.signupEmailInput.fill('ana.example.com');
  await loginPage.signupPasswordInput.fill('kratko');
  await loginPage.signupButton.click();

  await expect(loginPage.alert).toContainText(hr.signup.form.error.address);
  await expect(loginPage.alert).toContainText(hr.signup.form.error.password);
  await expect(loginPage.signupEmailInput).toHaveValue('ana.example.com');
  await expect(page).toHaveURL('/registracija');
});

test('a valid signup lands on the one neutral screen, with the resend throttled', async ({ page, loginPage }) => {
  const address = `e2e-signup-${randomUUID()}@example.com`;
  await page.goto('/registracija');
  await loginPage.signupEmailInput.fill(address);
  await loginPage.signupPasswordInput.fill(`e2e-${randomUUID()}`);
  await loginPage.signupButton.click();

  await expect(loginPage.heading(hr.signup.sent.heading)).toBeVisible();
  await expect(loginPage.sentBody).toBeVisible();
  await expect(loginPage.sentAddress(address)).toBeVisible();
  await expect(loginPage.resendWaiting).toHaveAttribute('aria-disabled', 'true');

  await loginPage.correctAddressButton.click();
  await expect(loginPage.signupEmailInput).toHaveValue(address);
});

test('Potvrda sends nothing on load, and a dead link names no address', async ({ page, loginPage }) => {
  // Every verify, with or without a query (a GET `…/verify?token=…` too), and
  // how it was sent. A preflight is not a verify.
  const verifies: { method: string; body: string }[] = [];
  await page.route(/\/auth\/v1\/verify(\?|$)/, async (route) => {
    const request = route.request();
    if (request.method() !== 'OPTIONS') verifies.push({ method: request.method(), body: request.postData() ?? '' });
    await route.continue();
  });

  const tokenHash = '0'.repeat(56);
  await page.goto(`/potvrda?token_hash=${tokenHash}&type=signup`);
  await expect(loginPage.confirmButton).toBeVisible();
  await page.waitForLoadState('networkidle');
  expect(verifies, 'the page verified on load').toEqual([]);
  // The token left the address bar and the history entry once read (security review of 19.2).
  expect(page.url()).not.toContain('token_hash');

  // STORY 19.3 (C8): a signup's link is the password form; its one press
  // verifies, then saves. A form the page refuses sends nothing.
  await loginPage.confirmButton.click();
  expect(verifies, 'an empty password form verified').toEqual([]);
  const chosen = `e2e-${randomUUID()}`;
  await loginPage.linkPasswordInput.fill(chosen);
  await loginPage.linkRepeatInput.fill(chosen);
  await loginPage.confirmButton.click();
  await expect(loginPage.heading(hr.signup.dead.heading)).toBeVisible();
  // D2 (review 2 of 19.3): a dead SIGNUP link offers recovery, the way back
  // for an account confirmed with no password yet.
  await expect(loginPage.deadLinkRecoverLink).toBeVisible();
  expect(verifies).toHaveLength(1);
  expect(verifies[0]?.method).toBe('POST');
  expect(verifies[0]?.body).toContain(tokenHash);

  await page.goto('/potvrda');
  await expect(loginPage.heading(hr.signup.dead.heading)).toBeVisible();
});

/** The CLI's mail catcher (`[local_smtp]` in `config.toml`), Mailpit's API. */
const MAIL_CATCHER = 'http://127.0.0.1:54324';

/** The `/potvrda` link of type `type` in a mail to `address`, once one arrives. */
async function linkMailedTo(address: string, type: 'signup' | 'recovery' = 'signup'): Promise<string> {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const search = await fetch(`${MAIL_CATCHER}/api/v1/search?query=${encodeURIComponent(`to:"${address}"`)}`);
    const found = (await search.json()) as { messages?: { ID: string }[] };
    for (const { ID } of found.messages ?? []) {
      const message = (await (await fetch(`${MAIL_CATCHER}/api/v1/message/${ID}`)).json()) as { HTML?: string };
      const link = new RegExp(`/potvrda\\?token_hash=([0-9a-f]+)&amp;type=${type}`).exec(message.HTML ?? '');
      if (link !== null) return `/potvrda?token_hash=${link[1] ?? ''}&type=${type}`;
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`no ${type} mail reached the catcher for ${address}`);
}

/** Signs `address` up, opens the mailed link and sets a password on it: lands on step 1. */
async function signUpAndConfirm(page: Page, loginPage: LoginPage, address: string): Promise<void> {
  await page.goto('/registracija');
  await loginPage.signupEmailInput.fill(address);
  // GoTrue requires a password at signup; confirmation forgets it (C8).
  await loginPage.signupPasswordInput.fill(`e2e-${randomUUID()}`);
  await loginPage.signupButton.click();
  await expect(loginPage.heading(hr.signup.sent.heading)).toBeVisible();

  await page.goto(await linkMailedTo(address));
  await loginPage.setPasswordOnLink(`e2e-${randomUUID()}`);
  await expect(loginPage.heading(hr.signup.setup.heading)).toBeVisible();
}

test('a mailed signup link sets the password, and step 1 founds a personal account (stories 19.3, 22.1)', async ({ page, loginPage }) => {
  const address = `e2e-found-${randomUUID()}@example.com`;
  const { setup } = hr.signup;
  try {
    await signUpAndConfirm(page, loginPage, address);

    // Step 1, *Tvoji podaci* (UX-DR86): no app shell, the signed-in address
    // named (C9), nothing pre-filled, and no organization name, slug or type.
    await expect(page).toHaveURL(/\/postavljanje/);
    await expect(loginPage.text(hr.signup.confirm.confirmed)).toBeVisible();
    await expect(loginPage.text(fill(setup.signedInAs, { email: address }))).toBeVisible();
    await expect(loginPage.navigation).toHaveCount(0);
    for (const label of [setup.adminName, setup.allowance, setup.leaveDay, setup.leaveMonth]) {
      await expect(loginPage.setupField(label)).toHaveValue('');
    }

    // Refused on the page, with nothing sent.
    await loginPage.setupSubmit.click();
    await expect(loginPage.alert).toContainText(setup.error.adminName);
    await expect(loginPage.alert).toContainText(setup.error.timezone);

    await loginPage.fillSetup();
    await loginPage.setupSubmit.click();

    // ORGANIZATION_CREATED: refreshed, claimed, and on *Moj turnus* (story
    // 22.3, AD-24 as amended: a personal account is not sent to steps 2-7).
    await expect(page).toHaveURL('/moj-turnus');
    await expect(loginPage.heading(hr.nav.mojTurnus)).toBeVisible();
    // STORY 22.2: the organization's setup card is withheld on *Danas*; STORY
    // 22.3: its own, *Upiši svoj turnus*, stands there instead.
    await page.goto('/danas');
    await expect(loginPage.onboardingCardTitle(plural(hr.onboarding.card.title, 5))).toHaveCount(0);
    await expect(loginPage.onboardingCardTitle(hr.onboarding.personal.title)).toBeVisible();
    // Steps 2-7 send a personal account back to *Danas*.
    await page.goto('/postavljanje/satni-pojasi');
    await expect(page).toHaveURL('/danas');
    await expect(loginPage.heading(hr.nav.danas)).toBeVisible();
  } finally {
    await removeSignup(address);
  }
});

test('a personal account sees only its own app, and is sent to Danas from an organization\'s routes (story 22.2)', async ({ page, loginPage }) => {
  // A signup, a founding and fourteen full page loads, each a cold app start: CI
  // measured every step passing and the whole past the default 30 s.
  test.slow();
  const address = `e2e-personal-${randomUUID()}@example.com`;
  try {
    await signUpAndConfirm(page, loginPage, address);
    await loginPage.fillSetup();
    await loginPage.setupSubmit.click();
    // STORY 22.3: founding lands on *Moj turnus*.
    await expect(page).toHaveURL('/moj-turnus');

    // Its six destinations, by data (AD-29), and none of an organization's.
    for (const name of [hr.nav.danas, hr.nav.kalendar, hr.nav.sati, hr.nav.godisnji, hr.nav.mojTurnus, hr.nav.postavke]) {
      await expect(loginPage.navigationLink(name, { exact: true })).toBeVisible();
    }
    for (const name of [hr.nav.zaOdluku, hr.nav.ljudi, hr.nav.rucniRaspored, hr.nav.povijestPromjena, hr.nav.timoviIRaspored, hr.nav.organizacija]) {
      await expect(loginPage.navigationLink(name, { exact: true })).toHaveCount(0);
    }
    // UX-DR87 (P-7): the contact line at the sidebar's foot, a `mailto:` to the build's address.
    await expect(loginPage.chromeContactLink).toHaveAttribute('href', /^mailto:/);

    // One guard: every hidden route sends it to *Danas*, by URL as by a stored link.
    for (const path of ['/za-odluku', '/ljudi', '/ljudi/smjene', '/rucni-raspored', '/povijest-promjena', '/timovi-i-raspored', '/kalendar/zamjena', '/godisnji/zatrazi', '/postavljanje/timovi']) {
      await page.goto(path);
      await expect(page, path).toHaveURL('/danas');
      await expect(loginPage.heading(hr.nav.danas)).toBeVisible();
    }

    // *Kalendar* is *Moj raspored* alone, with the contact line where *Svi timovi* was.
    await page.goto('/kalendar?prikaz=sve');
    await expect(loginPage.heading(hr.nav.kalendar)).toBeVisible();
    await expect(loginPage.text(hr.kalendar.mode.sve)).toHaveCount(0);
    await expect(loginPage.mainContactLink).toBeVisible();

    // *Godišnji*: the person records their own leave, never a request.
    await page.goto('/godisnji');
    await expect(loginPage.heading(hr.nav.godisnji)).toBeVisible();
    await expect(loginPage.linkNamed(hr.godisnji.request.action)).toHaveCount(0);
    await expect(loginPage.buttonNamed(fill(hr.ljudi.leaveRecord.recordName, { name: 'Ivana Horvat' }))).toBeVisible();

    // *Postavke* and *Moj turnus*.
    await page.goto('/organizacija');
    await expect(loginPage.heading(hr.nav.postavke)).toBeVisible();
    await page.goto('/moj-turnus');
    await expect(loginPage.heading(hr.nav.mojTurnus)).toBeVisible();
  } finally {
    await removeSignup(address);
  }
});

test('a personal account sets up its own shifts, turnus and a single day on Moj turnus (story 22.3)', async ({ page, loginPage }) => {
  // A signup, a founding, three forms with their checks and saves, and five
  // page loads: past the default 30 s, as 22.2's personal case is.
  test.slow();
  const address = `e2e-turnus-${randomUUID()}@example.com`;
  const { mojTurnus, rasporedOsobe, rotation } = hr;
  // Two days ahead by UTC: on or after the organization's today in any zone.
  const from = addDays(new Date().toISOString().slice(0, 10), 2);
  try {
    await signUpAndConfirm(page, loginPage, address);
    await loginPage.fillSetup();
    await loginPage.setupSubmit.click();
    await expect(page).toHaveURL('/moj-turnus');

    // The three blocks, in order (UX-DR88), and *Gotovo → Kalendar*.
    const headings = loginPage.main.getByRole('heading', { level: 2 });
    await expect(headings).toHaveText([mojTurnus.types.title, mojTurnus.turnus.title, mojTurnus.day.title]);
    await expect(loginPage.linkNamed(mojTurnus.done)).toHaveAttribute('href', '/kalendar');

    // *Moje smjene*: several in one form, every row empty, no kind chosen (FR-97, P-5).
    await loginPage.buttonNamed(mojTurnus.types.open).click();
    const types = loginPage.dialog(mojTurnus.types.heading);
    const first = types.getByRole('group', { name: fill(mojTurnus.types.row, { position: '1' }) });
    await expect(first.getByLabel(rotation.shiftTypes.name)).toHaveValue('');
    await expect(first.getByLabel(rotation.shiftTypes.kind)).toHaveValue('');
    await expect(first.getByLabel(rotation.shiftTypes.start)).toHaveCount(0);
    await first.getByLabel(rotation.shiftTypes.name).fill('Jutarnja');
    await first.getByLabel(rotation.shiftTypes.kind).selectOption({ label: rotation.shiftTypes.working });
    await first.getByLabel(rotation.shiftTypes.start).fill('06:00');
    await first.getByLabel(rotation.shiftTypes.end).fill('14:00');
    await types.getByRole('button', { name: mojTurnus.types.addRow, exact: true }).click();
    const second = types.getByRole('group', { name: fill(mojTurnus.types.row, { position: '2' }) });
    await expect(second.getByLabel(rotation.shiftTypes.name)).toHaveValue('');
    await second.getByLabel(rotation.shiftTypes.name).fill('Odmor');
    await second.getByLabel(rotation.shiftTypes.kind).selectOption({ label: rotation.shiftTypes.nonworking });
    await types.getByRole('button', { name: mojTurnus.types.save, exact: true }).click();
    await expect(types).toHaveCount(0);
    await expect(loginPage.statusWith(plural(mojTurnus.types.saved, 2))).toBeVisible();

    // A type is edited in its dialog over *Moj turnus*, at its own URL, and closes back to it.
    await loginPage.linkNamed(fill(rotation.shiftTypes.edit, { name: 'Jutarnja' })).click();
    await expect(page).toHaveURL(/\/moj-turnus\/smjene\//);
    await loginPage.dialog().getByRole('button', { name: rotation.shiftTypes.close, exact: true }).click();
    await expect(page).toHaveURL('/moj-turnus');

    // *Danas* still asks for the turnus.
    await page.goto('/danas');
    await expect(loginPage.text(hr.onboarding.personal.turnusLeft)).toBeVisible();
    await expect(loginPage.text(hr.onboarding.personal.shiftTypesLeft)).toHaveCount(0);
    await loginPage.linkNamed(hr.onboarding.personal.open).click();
    await expect(page).toHaveURL('/moj-turnus');

    // *Turnus*: own pattern from a date, *Vrijedi od* empty until chosen, never a team's.
    await loginPage.buttonNamed(mojTurnus.turnus.set).click();
    const turnus = loginPage.dialog(mojTurnus.turnus.title);
    await expect(turnus.getByLabel(rasporedOsobe.from)).toHaveValue('');
    await expect(turnus.getByRole('radio', { name: new RegExp(rasporedOsobe.source.team) })).toHaveCount(0);
    await expect(turnus.getByRole('radio', { name: new RegExp(mojTurnus.turnus.source.personal) })).toBeChecked();
    await turnus.getByLabel(rasporedOsobe.from).fill(from);
    await turnus.getByLabel(rasporedOsobe.pattern).selectOption({ label: rasporedOsobe.newPattern });
    await turnus.getByLabel(fill(rasporedOsobe.stepType, { position: '1' })).selectOption({ label: 'Jutarnja' });
    await turnus.getByLabel(fill(rasporedOsobe.stepCount, { position: '1' })).fill('2');
    await turnus.getByRole('button', { name: rasporedOsobe.addStep, exact: true }).click();
    await turnus.getByLabel(fill(rasporedOsobe.stepType, { position: '2' })).selectOption({ label: 'Odmor' });
    await turnus.getByLabel(fill(rasporedOsobe.stepCount, { position: '2' })).fill('2');
    // Which day of the pattern *Vrijedi od* is: the person's choice, none made for them.
    await expect(turnus.getByLabel(rasporedOsobe.start)).toHaveValue('-1');
    await turnus.getByLabel(rasporedOsobe.start).selectOption({ label: fill(rasporedOsobe.startOption, { day: '1', name: 'Jutarnja' }) });
    await turnus.getByRole('button', { name: rasporedOsobe.next, exact: true }).click();

    // *Što se mijenja*: the first four weeks before anything is saved.
    const preview = loginPage.dialog(rasporedOsobe.preview.title);
    const weeks = preview.getByRole('region', { name: mojTurnus.turnus.fourWeeks });
    await expect(weeks).toBeVisible();
    await expect(weeks.getByText('Jutarnja', { exact: true })).toHaveCount(14);
    await preview.getByRole('button', { name: rasporedOsobe.preview.save, exact: true }).click();
    await expect(loginPage.statusWith(mojTurnus.turnus.saved)).toBeVisible();

    // Both facts exist: the card is gone from *Danas*.
    await page.goto('/danas');
    await expect(loginPage.heading(hr.nav.danas)).toBeVisible();
    await expect(loginPage.onboardingCardTitle(hr.onboarding.personal.title)).toHaveCount(0);

    // *Pojedinačni dani*: one date to a day off, nothing chosen for the person first.
    await page.goto('/moj-turnus');
    await loginPage.buttonNamed(mojTurnus.day.open).click();
    const day = loginPage.dialog(mojTurnus.day.title);
    await expect(day.getByLabel(mojTurnus.day.date)).toHaveValue('');
    await expect(day.getByLabel(mojTurnus.day.value)).toHaveValue('');
    await day.getByLabel(mojTurnus.day.date).fill(from);
    await day.getByLabel(mojTurnus.day.value).selectOption({ label: mojTurnus.day.off });
    await day.getByRole('button', { name: mojTurnus.day.next, exact: true }).click();
    await loginPage.dialog(rasporedOsobe.preview.title).getByRole('button', { name: rasporedOsobe.preview.save, exact: true }).click();
    await expect(loginPage.statusWith(mojTurnus.day.saved)).toBeVisible();

    // One URL for one page: *Postavke rotacije* sends a personal account to *Moj turnus*.
    await page.goto('/postavke-rotacije');
    await expect(page).toHaveURL('/moj-turnus');
  } finally {
    await removeSignup(address);
  }
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('a personal account’s phone bar holds its own four places, and Više the rest and the contact line (story 22.6, the 22.2 deferral)', async ({ page, loginPage }) => {
    // A signup, a founding and a sheet: past the default 30 s, as 22.2's case is.
    test.slow();
    const address = `e2e-personal-phone-${randomUUID()}@example.com`;
    try {
      await signUpAndConfirm(page, loginPage, address);
      await loginPage.fillSetup();
      await loginPage.setupSubmit.click();
      await expect(page).toHaveURL('/moj-turnus');

      // UX-DR87 (PERSONAL_PHONE_TABS): Danas, Kalendar, Sati, Godišnji, and Više.
      for (const name of [hr.nav.danas, hr.nav.kalendar, hr.nav.sati, hr.nav.godisnji]) {
        await expect(loginPage.navigationLink(name, { exact: true })).toBeVisible();
      }
      // Exactly those four: Moj turnus and Postavke are in Više, never a fifth tab.
      for (const name of [hr.nav.zaOdluku, hr.nav.ljudi, hr.nav.mojTurnus, hr.nav.postavke]) {
        await expect(loginPage.navigationLink(name, { exact: true })).toHaveCount(0);
      }

      // Više: Moj turnus and Postavke, none of an organization's places, and the contact line.
      await loginPage.moreButton.click();
      await expect(loginPage.moreSheet).toBeVisible();
      for (const name of [hr.nav.mojTurnus, hr.nav.postavke]) {
        await expect(loginPage.moreSheet.getByRole('link', { name, exact: true })).toBeVisible();
      }
      for (const name of [hr.nav.rucniRaspored, hr.nav.povijestPromjena, hr.nav.timoviIRaspored, hr.nav.organizacija]) {
        await expect(loginPage.moreSheet.getByRole('link', { name, exact: true })).toHaveCount(0);
      }
      await expect(loginPage.moreSheet.getByRole('link', { name: hr.signup.business, exact: true })).toHaveAttribute('href', /^mailto:/);
    } finally {
      await removeSignup(address);
    }
  });
});

test('an unconfirmed sign-in is offered a new link, which lands on the neutral screen (story 19.3)', async ({ page, loginPage }) => {
  const address = `e2e-unconfirmed-${randomUUID()}@example.com`;
  const signupPassword = `e2e-${randomUUID()}`;
  try {
    await page.goto('/registracija');
    await loginPage.signupEmailInput.fill(address);
    await loginPage.signupPasswordInput.fill(signupPassword);
    await loginPage.signupButton.click();
    await expect(loginPage.heading(hr.signup.sent.heading)).toBeVisible();

    await loginPage.goto();
    // Story 22.7: the personal form, the default on a new device.
    await loginPage.emailInput.fill(address);
    await loginPage.passwordInput.fill(signupPassword);
    await loginPage.submitButton.click();
    await expect(loginPage.heading(hr.signup.unconfirmed.heading)).toBeVisible();
    await loginPage.unconfirmedResendButton.click();
    await expect(loginPage.heading(hr.signup.sent.heading)).toBeVisible();
  } finally {
    await removeSignup(address);
  }
});

test('a recovery link sets a new password through its own form (story 19.3)', async ({ page, loginPage }) => {
  const address = `e2e-recovery-${randomUUID()}@example.com`;
  try {
    await signUpAndConfirm(page, loginPage, address);
    // Signed out on this device: the stored session goes with the storage.
    await page.evaluate(() => {
      window.localStorage.clear();
    });

    await page.goto('/zaboravljena-lozinka');
    await loginPage.signupEmailInput.fill(address);
    await loginPage.recoverButton.click();
    await expect(loginPage.text(hr.signup.recover.sent)).toBeVisible();

    const link = await linkMailedTo(address, 'recovery');
    expect(link).toContain('type=recovery');
    await page.goto(link);
    await expect(loginPage.heading(hr.signup.recovery.heading)).toBeVisible();
    await loginPage.setPasswordOnLink(`e2e-${randomUUID()}`, 'recovery');
    // A confirmed, claimless email identity continues to step 1.
    await expect(loginPage.heading(hr.signup.setup.heading)).toBeVisible();
  } finally {
    await removeSignup(address);
  }
});

test('a deep link opened before founding is where founding lands (story 19.3, D7)', async ({ page, loginPage }) => {
  const address = `e2e-deep-${randomUUID()}@example.com`;
  try {
    await signUpAndConfirm(page, loginPage, address);

    // The claimless founder opens a destination: the app's guard sends it to
    // step 1, carrying the location.
    await page.goto('/kalendar');
    await expect(page).toHaveURL(/\/postavljanje\?povratak=%2Fkalendar/);
    await expect(loginPage.heading(hr.signup.setup.heading)).toBeVisible();

    await loginPage.fillSetup();
    await loginPage.setupSubmit.click();
    await expect(page).toHaveURL('/kalendar');
  } finally {
    await removeSignup(address);
  }
});
