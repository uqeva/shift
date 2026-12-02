import { expect, type Locator } from '@playwright/test';

import { fill, hr } from '../utils/i18n.ts';
import { BasePage } from './base.page.ts';

/** A literal for a RegExp. */
function escaped(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * `/prijava` and `/prijava/:slug`: one sign-in form (story 7.7). With a slug in
 * the URL the organization is a read-only row with `Promijeni`; without one it
 * is a field, prefilled from the last organization signed into on this device.
 *
 * STORY 22.7: personal first. While signup is offered (the local stack and CI),
 * a segmented control (a radio group) at the top picks *Osobni račun* (e-mail
 * and password, the default on a new device) or *Član organizacije* (the form
 * above). An organization's link opens the member form; the choice is
 * remembered on the device.
 */
export class LoginPage extends BasePage {
  readonly path = '/prijava';

  /** The brand panel's Smjenko mark (from `lg` up; story 21.24). It is
   *  decorative (`aria-hidden`), so it is found by its own stable hook. */
  get brandMark(): Locator {
    return this.page.locator('[data-brand-mark]');
  }

  /** The brand panel's product name (from `lg` up). */
  get brandName(): Locator {
    return this.page.getByText(hr.auth.brand.name, { exact: true });
  }

  /** The sign-in form's h1. */
  get signInHeading(): Locator {
    return this.heading(hr.auth.heading);
  }

  /** The organization field, on bare `/prijava` or after `Promijeni`. */
  get organizationInput(): Locator {
    return this.page.getByRole('textbox', { name: hr.auth.organization.label, exact: true });
  }

  /** The URL slug's read-only row, on `/prijava/:slug`. */
  get organizationRow(): Locator {
    return this.page.getByRole('group', { name: hr.auth.organization.label, exact: true });
  }

  /** Promijeni, on the URL slug's row. */
  get changeOrganizationButton(): Locator {
    return this.page.getByRole('button', { name: hr.auth.organization.changeLabel, exact: true });
  }

  /** The member form's username: *Korisničko ime* beside the segment, or
   *  *Korisničko ime ili e-mail* when the build offers no signup. */
  get usernameInput(): Locator {
    return this.page.getByLabel(new RegExp(`^(${escaped(hr.auth.usernameOnly)}|${escaped(hr.auth.username)})$`));
  }

  /** Story 22.7: the segmented control, a radio group named *Vrsta računa*. */
  get modeGroup(): Locator {
    return this.page.getByRole('radiogroup', { name: hr.auth.mode.label, exact: true });
  }

  /** Story 22.7: the segmented control's *Osobni račun*. */
  get personalModeRadio(): Locator {
    return this.page.getByRole('radio', { name: hr.auth.mode.personal, exact: true });
  }

  /** Story 22.7: the segmented control's *Član organizacije*. */
  get memberModeRadio(): Locator {
    return this.page.getByRole('radio', { name: hr.auth.mode.member, exact: true });
  }

  /** Story 22.7: the personal form's address field. */
  get emailInput(): Locator {
    return this.page.getByLabel(hr.auth.email, { exact: true });
  }

  /** Story 22.7: opens the member form when the segment is offered and not on it. */
  async chooseMemberForm(): Promise<void> {
    await expect(this.passwordInput).toBeVisible();
    if ((await this.memberModeRadio.count()) > 0 && !(await this.memberModeRadio.isChecked())) {
      await this.memberModeRadio.click();
      await expect(this.memberModeRadio).toBeChecked();
    }
    await expect(this.usernameInput).toBeVisible();
  }

  get passwordInput(): Locator {
    return this.page.getByLabel(hr.auth.password, { exact: true });
  }

  /** Prikaži lozinku, the toggle inside the password field. */
  get passwordToggle(): Locator {
    return this.page.getByRole('button', { name: hr.auth.passwordShow, exact: true });
  }

  /** Prijava, or Prijava… while signing in: the one submit button, by type,
   *  since its name changes while the exchange is in flight. */
  get submitButton(): Locator {
    return this.page.locator('form button[type="submit"]');
  }

  /** Zaboravljena lozinka?, the disclosure under the button. */
  get forgotButton(): Locator {
    return this.page.getByRole('button', { name: hr.auth.forgot.trigger, exact: true });
  }

  /** The panel the disclosure opens. */
  get forgotPanel(): Locator {
    return this.page.locator('#forgot-password');
  }

  /** Retro 10 A5: the offer a signed-in visitor gets on another organization's link. */
  get switchHeading(): Locator {
    return this.heading(hr.auth.switch.heading);
  }

  /** The offer's text, naming both organizations by slug. */
  switchBody(current: string, target: string): Locator {
    return this.page.getByText(fill(hr.auth.switch.body, { current, target }), { exact: true });
  }

  /** Sign out of this organization and open the other one's form. */
  switchButton(target: string): Locator {
    return this.page.getByRole('button', { name: fill(hr.auth.switch.switch, { target }), exact: true });
  }

  /** Stay signed in to this organization. */
  stayButton(current: string): Locator {
    return this.page.getByRole('button', { name: fill(hr.auth.switch.stay, { current }), exact: true });
  }

  // ------------------------------------------------- story 19.2: signup screens

  /** *Prijava*'s way to `/registracija` (bare `/prijava` only). */
  get registerLink(): Locator {
    return this.page.getByRole('link', { name: hr.signup.signIn.registerLink, exact: true });
  }

  /** The hint the organization field shows while the entry is an address. */
  get emailOrganizationHint(): Locator {
    return this.page.locator('#organization-hint');
  }

  /** The forgot panel's *Nova lozinka e-mailom*. */
  get recoverByEmailLink(): Locator {
    return this.page.getByRole('link', { name: hr.signup.forgot.emailLink, exact: true });
  }

  /** The address field of `/registracija` and `/zaboravljena-lozinka`. */
  get signupEmailInput(): Locator {
    return this.page.getByLabel(hr.signup.form.email, { exact: true });
  }

  get signupPasswordInput(): Locator {
    return this.page.getByLabel(hr.signup.form.password, { exact: true });
  }

  get signupButton(): Locator {
    return this.page.getByRole('button', { name: hr.signup.form.submit, exact: true });
  }

  get recoverButton(): Locator {
    return this.page.getByRole('button', { name: hr.signup.recover.submit, exact: true });
  }

  /** Story 22.5 (UX-DR89, O2): the sentence under the form that links the terms and the privacy notice. */
  get signupLegal(): Locator {
    return this.page.locator('#signup-legal');
  }

  /** The Callout telling a member of an existing organization not to register. */
  get memberCallout(): Locator {
    return this.page.getByText(hr.signup.member.heading, { exact: true });
  }

  /** The neutral screen's sentence and the address it shows. */
  get sentBody(): Locator {
    return this.page.getByText(hr.signup.sent.body, { exact: true });
  }

  sentAddress(address: string): Locator {
    return this.page.getByText(fill(hr.signup.sent.typed, { address }), { exact: true });
  }

  /**
   * *Pošalji ponovno*, while the throttle runs. STORY 19.4 (D10): its name
   * stays *Pošalji ponovno*; the countdown is visible text hidden from the
   * accessibility tree, and the button is `aria-disabled` while it runs.
   */
  get resendWaiting(): Locator {
    const [before = '', after = ''] = hr.signup.sent.resendIn.split('{time}');
    return this.page
      .getByRole('button', { name: hr.signup.sent.resend, exact: true })
      .filter({ hasText: new RegExp(`${before}\\d:\\d\\d${after}`) })
      .and(this.page.locator('[aria-disabled="true"]'));
  }

  /** Setup's forward control while the step's fact is missing (story 19.4, UX-DR65). */
  get setupSkipLink(): Locator {
    return this.page.getByRole('link', { name: hr.onboarding.frame.skip, exact: true });
  }

  /** A setup rail row by its step's name and its state's word, the number hidden (story 19.4). */
  setupRailStep(step: string, state: string): Locator {
    const escape = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return this.page.getByRole('link', { name: new RegExp(`^${escape(step)}\\s*${escape(state)}$`) }).first();
  }

  /** Setup's forward control once the step's fact exists: *Dalje: {step}* (story 19.4). */
  setupNextLink(step: string): Locator {
    return this.page.getByRole('link', { name: fill(hr.onboarding.frame.next, { step }), exact: true });
  }

  /** The *Danas* card's *Sakrij*, its confirmation, and a link to a step on it (story 19.4). */
  get onboardingHideButton(): Locator {
    return this.page.getByRole('button', { name: hr.onboarding.card.hide, exact: true });
  }

  get onboardingConfirmHide(): Locator {
    return this.page.getByRole('button', { name: hr.onboarding.card.confirm, exact: true });
  }

  /**
   * The *Danas* card's title (story 19.4): an h2 under *Danas*'s h1, so
   * never `heading()`, which pins level 1.
   */
  onboardingCardTitle(title: string): Locator {
    return this.page.getByRole('heading', { level: 2, name: title, exact: true });
  }

  onboardingCardLink(step: string): Locator {
    return this.page.getByRole('link', { name: step, exact: true }).first();
  }

  /** The setup frame's *Izađi iz postavljanja*, to *Danas* (story 19.4). */
  get setupExitLink(): Locator {
    return this.page.getByRole('link', { name: hr.onboarding.frame.exit, exact: true });
  }

  get correctAddressButton(): Locator {
    return this.page.getByRole('button', { name: hr.signup.sent.correct, exact: true });
  }

  /** A dead link's way to recovery, *Zatraži novu poveznicu* (story 19.3, D2). */
  get deadLinkRecoverLink(): Locator {
    return this.page.getByRole('link', { name: hr.signup.dead.recover, exact: true });
  }

  /** `/potvrda`'s press on a signup's link: *Potvrdi i spremi lozinku* (story 19.3, C8). */
  get confirmButton(): Locator {
    return this.page.getByRole('button', { name: hr.signup.confirm.submit, exact: true });
  }

  /** `/potvrda`'s password form, on a signup's and a recovery link (story 19.3, C8). */
  get linkPasswordInput(): Locator {
    return this.page.getByLabel(hr.auth.setPassword.password, { exact: true });
  }

  get linkRepeatInput(): Locator {
    return this.page.getByLabel(hr.auth.setPassword.repeat, { exact: true });
  }

  /** A field of `/postavljanje` step 1, by its label (story 19.3, UX-DR66; personal since 22.1, UX-DR86). */
  setupField(label: string): Locator {
    return this.page.getByLabel(label, { exact: true });
  }

  /** *Stvori svoj račun*. */
  get setupSubmit(): Locator {
    return this.page.getByRole('button', { name: hr.signup.setup.submit, exact: true });
  }

  /** The device zone's *Potvrdi*. */
  get setupConfirmZone(): Locator {
    return this.page.getByRole('button', { name: hr.signup.setup.timezoneConfirm, exact: true });
  }

  /** Fills step 1 with neutral values; the zone is confirmed, or chosen when the device names none. */
  async fillSetup(): Promise<void> {
    const { setup } = hr.signup;
    if (await this.setupConfirmZone.isVisible()) {
      await this.setupConfirmZone.click();
    } else {
      await this.setupField(setup.timezone).selectOption('Europe/Zagreb');
    }
    await this.setupField(setup.leaveDay).selectOption('1');
    await this.setupField(setup.leaveMonth).selectOption('1');
    await this.setupField(setup.adminName).fill('Ivana Horvat');
    await this.setupField(setup.allowance).fill('20');
  }

  /** A recovery link's press, *Spremi novu lozinku*. */
  get saveRecoveryButton(): Locator {
    return this.page.getByRole('button', { name: hr.signup.recovery.submit, exact: true });
  }

  /** An unconfirmed sign-in's *Pošalji novu poveznicu*. */
  get unconfirmedResendButton(): Locator {
    return this.page.getByRole('button', { name: hr.signup.unconfirmed.resend, exact: true });
  }

  /** `/potvrda`'s password form, filled and pressed (a signup's link, or `recovery`). */
  async setPasswordOnLink(password: string, link: 'signup' | 'recovery' = 'signup'): Promise<void> {
    await this.linkPasswordInput.fill(password);
    await this.linkRepeatInput.fill(password);
    await (link === 'signup' ? this.confirmButton : this.saveRecoveryButton).click();
  }

  /** The real sign-in from bare `/prijava`, through GoTrue. Leaves the page
   *  wherever the attempt lands. */
  async submitSignIn(slug: string, username: string, password: string): Promise<void> {
    await this.goto();
    await this.continueSignIn(slug, username, password);
  }

  /** The same from wherever the form already is — after a signed-out
   *  redirect, whose return target rides the URL as `povratak`. */
  async continueSignIn(slug: string, username: string, password: string): Promise<void> {
    await this.fillCredentialsFor(slug, username, password);
    await this.submitButton.click();
  }

  /** Organization, username and password, without submitting. On a slug URL
   *  the row already names the organization, so only the two credentials are
   *  typed; otherwise the field is filled, replacing any prefill. */
  async fillCredentialsFor(slug: string, username: string, password: string): Promise<void> {
    // Story 22.7: a new device opens on *Osobni račun*; these are a member's.
    await this.chooseMemberForm();

    if (await this.organizationInput.isVisible()) {
      await this.organizationInput.fill(slug);
    } else {
      await expect(this.organizationRow).toContainText(slug);
    }

    await this.usernameInput.fill(username);
    await this.passwordInput.fill(password);
  }

  /** Signs in and waits for the landing destination. */
  async signIn(slug: string, username: string, password: string): Promise<void> {
    await this.submitSignIn(slug, username, password);
    await expect(this.page).toHaveURL('/danas');
    await expect(this.heading(hr.nav.danas)).toBeVisible();
  }
}
