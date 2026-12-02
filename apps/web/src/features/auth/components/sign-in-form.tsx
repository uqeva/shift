import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';

import { OfflineWriteNote } from '@/components/offline-write-note';
import { Button } from '@/components/ui/button';
import { Callout, CalloutBody, CalloutDescription, CalloutTitle } from '@/components/ui/callout';
import { Buildings, Envelope, Eye, EyeSlash, Key, Lock, User } from '@/components/ui/icon';
import { IconTile } from '@/components/ui/icon-tile';
import { Input } from '@/components/ui/input';
import { InputGroup, InputGroupAction, InputGroupIcon } from '@/components/ui/input-group';
import { Label } from '@/components/ui/label';
import { Notice } from '@/components/ui/notice';
import { RadioGroup, RadioSegment } from '@/components/ui/radio-group';
import type { SignInScreenState } from '@/features/auth/hooks/use-sign-in';
import { signInMessageKey } from '@/features/auth/services/sign-in';
import { MEMBER, PERSONAL } from '@/features/auth/services/sign-in-mode';
import { t } from '@/lib/i18n';
import { useWriteGate } from '@/lib/offline/use-write-gate';

/**
 * The sign-in form (story 7.7): three values — the organization, the username
 * and the password — one refusal, one button, and the forgotten-password
 * disclosure. One form on both `/prijava` and `/prijava/$slug`, and no other
 * step.
 *
 * THE ORGANIZATION IS A ROW OR A FIELD. With the slug in the URL it is a
 * labelled row showing the slug as text, read-only, with `Promijeni`, which
 * swaps in the field prefilled with that slug. Without it, it is the field,
 * prefilled from this device or empty. Nothing about the organization is looked
 * up before sign-in: no name, no logo, no "does it exist" (NFR-4, 1.3b).
 *
 * The `<form>` element is what makes the browser's own credential manager fill
 * and offer to save the username and password — `autoComplete` on a field
 * outside a form is ignored. `method="post"` stays even though the handler
 * runs: if the handler ever does NOT run — a bundle that failed to load, a
 * script error — the browser submits the form itself, and the default method is
 * GET, which would put whatever was typed into the password field into the URL,
 * the browser history and the CDN's request log.
 *
 * ONE error message for a wrong organization, username or password, and that is
 * the point rather than an economy: see `@/features/auth/services/sign-in`. It
 * is bound to all three values. `destructive` is not used for it — UX-DR4
 * reserves that token exclusively for an unresolved conflict, and
 * `theme-contrast.test.ts` measures it only against shift fills, so there is no
 * contrast evidence for it on a form.
 *
 * Sizing: `h-11` is 44 px, the tap-target floor UX-DR40 sets, and every field
 * and button carries it — the inherited shadcn primitives are `h-9`.
 *
 * PERSONAL FIRST (story 22.7). Above the form, while signup is offered, a
 * segmented control (a radio group: one tab stop, the arrow keys move and
 * choose) picks *Osobni račun*, an e-mail address and a password, or *Član
 * organizacije*, the three values above. The personal form is the default; an
 * organization's link opens the member form (`use-sign-in.ts`).
 */
export function SignInForm({ screen }: { readonly screen: SignInScreenState }): ReactNode {
  const {
    passwordField,
    personal,
    passwordShown,
    failure,
    pending,
    forgotOpen,
    togglePassword,
    toggleForgot,
    submit,
  } = screen;
  // STORY 8.3a: offline, Prijava is gated and the note says why.
  const gate = useWriteGate();
  // Every `aria-describedby` that names the refusal is CONDITIONAL, because the
  // element it names exists only while there is a failure. A reference to an
  // absent id is not an error, it is simply ignored — which is worse: the
  // attribute is there, a source-level assertion resolves it against the file,
  // and the common case is a control announcing a description that is not on
  // the page.

  return (
    <div className="grid gap-6">
      {screen.modeOffered ? <ModeControl screen={screen} /> : null}
      <form
        method="post"
        noValidate
        onSubmit={(event) => {
          if (!gate.online) {
            event.preventDefault();
            return;
          }
          void submit(event);
        }}
        className="grid gap-6"
      >
        {personal ? <EmailValue screen={screen} /> : <MemberValues screen={screen} />}
        <div className="grid gap-2">
          <Label htmlFor="password">{t('auth.password')}</Label>
          {/* THE TOGGLE sits inside the field. Its name stays the same and
              `aria-pressed` carries the state, the toggle-button pattern, so
              nothing is re-announced as a different control. Switching the
              `type` keeps the value: it is the same element. */}
          <InputGroup className="[&>input]:pr-12">
            <InputGroupIcon>
              <Lock />
            </InputGroupIcon>
            <Input
              ref={passwordField}
              id="password"
              name="password"
              type={passwordShown ? 'text' : 'password'}
              autoComplete="current-password"
              required
              aria-describedby={failure === null ? undefined : 'sign-in-error'}
              className="h-11"
            />
            <InputGroupAction>
              <Button
                type="button"
                variant="ghost"
                className="h-11 w-11 p-0"
                aria-label={t('auth.passwordShow')}
                aria-pressed={passwordShown}
                aria-controls="password"
                onClick={togglePassword}
              >
                {/* The state is SEEN as well as announced: a crossed eye while
                    the password is shown. The name stays the same. */}
                {passwordShown ? <EyeSlash aria-hidden /> : <Eye aria-hidden />}
              </Button>
            </InputGroupAction>
          </InputGroup>
        </div>
        {/* Rendered only once there is something to say. `role="alert"` is
            what announces it to a screen-reader user on insertion; nothing
            in the tab order passes through it, and every value points at it
            so it is also reachable by moving between them. */}
        {failure === null ? null : (
          <Notice id="sign-in-error" role="alert">
            {t(signInMessageKey(failure))}
          </Notice>
        )}
        <OfflineWriteNote gate={gate} signIn />
        <div className="grid gap-4">
          {/* `aria-disabled`, NEVER `disabled`, while the exchange is in
              flight. `disabled` on the button somebody has just pressed takes
              it out of the tab order and drops keyboard focus to `<body>`
              mid-flow; marked this way it stays focused and says it is inert,
              and the hook's in-flight ref is what refuses a second submit.
              `aria-busy` says why, and the label says it in words. */}
          <Button
            className="h-11 w-full aria-disabled:opacity-50"
            type="submit"
            aria-disabled={gate.disabled || pending}
            aria-describedby={gate.describedBy()}
            aria-busy={pending}
          >
            {pending ? t('auth.pending') : t('auth.submit')}
          </Button>
          {/* A DISCLOSURE, not a link: these accounts have no self-service
              reset, so there is nowhere to go. It opens the fact in place,
              below the button. The panel is always in the tree and only
              `hidden` while closed, so `aria-controls` never names an absent
              id. */}
          <Button
            type="button"
            variant="link"
            className="h-11 justify-self-start px-0"
            aria-expanded={forgotOpen}
            aria-controls="forgot-password"
            onClick={toggleForgot}
          >
            {t('auth.forgot.trigger')}
          </Button>
          {/* STORY 19.2 (UX-DR64), split by story 22.7: the panel answers for
              the form on screen. The personal form's path is the e-mail link;
              the member form's is today's text, unchanged: the administrator
              sets a new password. */}
          <Callout id="forgot-password" hidden={!forgotOpen}>
            {/* ONE child, stacked, so the panel's row layout never sets the
                text beside the link. */}
            <div className="grid min-w-0 flex-1 gap-4">
              {/* The e-mail path: the personal form's, and the member form's
                  too while its entry is an address (UX-DR62). */}
              {personal || (screen.signupOffered && screen.emailEntry) ? (
                <div className="grid gap-2">
                  <p className="text-sm text-muted-foreground">{t('signup.forgot.emailBody')}</p>
                  <Button asChild variant="outline" className="h-11 w-full">
                    <Link to="/zaboravljena-lozinka">{t('signup.forgot.emailLink')}</Link>
                  </Button>
                </div>
              ) : null}
              {personal ? null : (
                <CalloutBody>
                  <IconTile variant="primary">
                    <Key />
                  </IconTile>
                  <div className="min-w-0">
                    <CalloutTitle>{t('auth.forgot.heading')}</CalloutTitle>
                    <CalloutDescription>{t('auth.forgot.body')}</CalloutDescription>
                  </div>
                </CalloutBody>
              )}
            </div>
          </Callout>
          {/* UX-DR62: only on bare `/prijava`, so a member who followed their
              organization's link is never offered a new account; since story
              22.7 only under the personal form. The link is a 44 px target
              like every control (CI of 19.2). */}
          {screen.registerOffered ? (
            <p className="flex flex-wrap items-center gap-x-1 text-sm">
              <span>{t('signup.signIn.register')}</span>
              <Link to="/registracija" className="inline-flex min-h-11 items-center font-medium underline underline-offset-4">
                {t('signup.signIn.registerLink')}
              </Link>
            </p>
          ) : null}
        </div>
      </form>
    </div>
  );
}

/**
 * STORY 22.7: the personal form's identity, its one address field. A component
 * of its own, as the organization's is, so each form is a plain return.
 */
function EmailValue({ screen }: { readonly screen: SignInScreenState }): ReactNode {
  const { emailField, focusOnMount, failure } = screen;

  return (
    <div className="grid gap-2">
      <Label htmlFor="email">{t('auth.email')}</Label>
      {/* STORY 22.7: the personal form's one identity field, an address.
          `autoComplete="username"` because it is the account's sign-in
          name to a credential manager; `type="email"` for the keyboard. */}
      <InputGroup>
        <InputGroupIcon>
          <Envelope />
        </InputGroupIcon>
        <Input
          ref={emailField}
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          required
          // eslint-disable-next-line jsx-a11y-x/no-autofocus -- the screen is this one form; focus opens on its first field, never after the segment moved (use-sign-in.ts).
          autoFocus={focusOnMount}
          defaultValue={screen.entryDefault}
          aria-describedby={failure === null ? undefined : 'sign-in-error'}
          className="h-11"
        />
      </InputGroup>
    </div>
  );
}

/**
 * The member form's identity (story 7.7): the organization, then the username.
 */
function MemberValues({ screen }: { readonly screen: SignInScreenState }): ReactNode {
  const { usernameField, focusOnMount, organizationFirst, failure } = screen;

  return (
    <>
      <OrganizationValue screen={screen} />
      <div className="grid gap-2">
        {/* STORY 22.7: beside the personal form the member form names only
            the username; with no segment it still takes an address too. */}
        <Label htmlFor="username">{screen.modeOffered ? t('auth.usernameOnly') : t('auth.username')}</Label>
        {/* A username is admin-issued and never an email, so none of the
            three text conveniences a phone keyboard applies by default
            are wanted: a capitalized first letter, an autocorrected
            surname-shaped string, and a red spelling underline under a
            perfectly valid credential. */}
        <InputGroup>
          <InputGroupIcon>
            <User />
          </InputGroupIcon>
          <Input
            ref={usernameField}
            id="username"
            name="username"
            type="text"
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            required
            autoFocus={focusOnMount && !organizationFirst}
            defaultValue={screen.entryDefault}
            onInput={screen.usernameInput}
            aria-describedby={failure === null ? undefined : 'sign-in-error'}
            className="h-11"
          />
        </InputGroup>
      </div>
    </>
  );
}

/**
 * STORY 22.7: *Osobni račun* | *Član organizacije*. A radio group (Radix): one
 * tab stop, the arrow keys move between the two and choose, Space chooses; its
 * name says what is chosen. Changing it swaps the form below and remembers the
 * choice on this device; focus stays on the segment.
 */
function ModeControl({ screen }: { readonly screen: SignInScreenState }): ReactNode {
  return (
    <RadioGroup
      value={screen.mode}
      onValueChange={screen.chooseMode}
      aria-label={t('auth.mode.label')}
      className="grid grid-cols-2 gap-1 rounded-lg border border-border bg-muted p-1"
    >
      <RadioSegment value={PERSONAL}>{t('auth.mode.personal')}</RadioSegment>
      <RadioSegment value={MEMBER}>{t('auth.mode.member')}</RadioSegment>
    </RadioGroup>
  );
}

/**
 * The organization: the URL slug's read-only row, or the field. A component of
 * its own so each branch is a plain return rather than a ternary nested in the
 * form's children.
 *
 * THE ROW shows the slug as a FACT, not an input: the link a DVD shares already
 * names the organization. Only the slug, never a name or a logo, which would
 * have to be looked up before sign-in. `Promijeni` swaps in the field,
 * prefilled with that slug and focused; the URL does not change.
 *
 * THE FIELD is prefilled from this device, or empty and focused.
 */
function OrganizationValue({ screen }: { readonly screen: SignInScreenState }): ReactNode {
  const {
    shownSlug,
    organizationField,
    organizationDefault,
    rememberedHere,
    organizationFirst,
    organizationEditable,
    failure,
    changeOrganization,
    organizationInput,
    emailEntry,
  } = screen;

  // STORY 19.2 (UX-DR62): while the entry is an address, the organization
  // stays where it is — nothing above the cursor moves — dimmed, not required
  // and not sent, and the hint says why.
  if (organizationEditable) {
    return (
      <div className="grid gap-2">
        <Label htmlFor="organization">{t('auth.organization.label')}</Label>
        {/* A slug is a DNS label typed by hand, so none of a phone
            keyboard's text conveniences are wanted. `autoComplete="off"`
            rather than `organization`: the WHATWG token names the
            organization's NAME, and this field takes its slug, so autofill
            would supply a value the slug rule always refuses. */}
        <InputGroup className={emailEntry ? 'opacity-50' : undefined}>
          <InputGroupIcon>
            <Buildings />
          </InputGroupIcon>
          <Input
            ref={organizationField}
            id="organization"
            name="organization"
            type="text"
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            required={!emailEntry}
            // DIMMED, NOT `disabled` (the form disables nothing, B298's
            // focus rule): read-only and marked inert while the entry is an
            // address; the hook never reads it then.
            readOnly={emailEntry}
            aria-disabled={emailEntry}
            defaultValue={organizationDefault}
            placeholder={t('auth.organization.placeholder')}
            onInput={organizationInput}
            // eslint-disable-next-line jsx-a11y-x/no-autofocus -- the screen is this one form; focus opens on its first empty field (use-sign-in.ts).
            autoFocus={screen.focusOnMount && organizationFirst}
            aria-describedby={
              failure === null ? 'organization-hint' : 'sign-in-error organization-hint'
            }
            className="h-11"
          />
        </InputGroup>
        {/* Says where the value came from only when this device supplied
            it, then how to find the slug at all. */}
        {/* THE HINT SAYS WHICH PATH IS IN FORCE (story 19.2, UX-DR62), and the
            other path's text sits under it in the same cell, invisible and
            hidden from assistive technology, so the cell is as tall as the
            taller one and swapping them moves nothing below it: the username
            field the cursor is in. */}
        <div className="grid text-sm text-muted-foreground [&>p]:col-start-1 [&>p]:row-start-1">
          <p id="organization-hint">
            {emailEntry ? <span>{t('signup.signIn.organizationHint')}</span> : null}
            {!emailEntry && rememberedHere ? <span>{t('auth.organization.remembered')} </span> : null}
            {emailEntry ? null : t('auth.organization.hint')}
          </p>
          <p aria-hidden className="invisible">
            {emailEntry && rememberedHere ? <span>{t('auth.organization.remembered')} </span> : null}
            {emailEntry ? t('auth.organization.hint') : t('signup.signIn.organizationHint')}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-2">
      <span id="organization-label" className="text-sm font-medium leading-none">
        {t('auth.organization.label')}
      </span>
      {/* The URL slug as a FACT, not an input: the link a DVD shares
          already names the organization. Only the slug — never a name or
          a logo, which would have to be looked up before sign-in. */}
      <div
        role="group"
        aria-labelledby="organization-label"
        aria-describedby={failure === null ? undefined : 'sign-in-error'}
        className={
          emailEntry
            ? 'flex min-w-0 items-center gap-3 rounded-md border-[1.5px] border-input bg-muted/40 pl-3 opacity-50'
            : 'flex min-w-0 items-center gap-3 rounded-md border-[1.5px] border-input bg-muted/40 pl-3'
        }
      >
        <Buildings aria-hidden className="size-4 shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1 truncate font-medium">{shownSlug}</span>
        {/* The organization in the FORM DATA too, so the `method="post"`
            fallback and anything reading the form carry it in both modes.
            Hidden, so it is no control and needs no label. An email sign-in
            ignores it (story 19.2): the hook never reads it for an address. */}
        <input type="hidden" name="organization" value={shownSlug} />
        {/* The group's description is not announced while tabbing, since a
            group is not focusable: the one focusable thing in the row carries
            the refusal too. */}
        <Button
          type="button"
          variant="ghost"
          className="h-11 shrink-0"
          aria-label={t('auth.organization.changeLabel')}
          aria-describedby={failure === null ? undefined : 'sign-in-error'}
          onClick={changeOrganization}
        >
          {t('auth.organization.change')}
        </Button>
      </div>
    </div>
  );
}
