import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { leafKeys, leafMessages } from '../apps/web/src/lib/i18n/resource-tree.fixture.ts';

/**
 * `hr.json` is the artifact story 1.1d multiplies, and nothing guarded it.
 *
 * Story 1.1c's own frozen boundary says: "No screen, navigation, nav label or
 * terminology string in the resource file — 1.1d owns every screen literal so
 * it reviews them in one place." That is a rule about a file whose whole
 * purpose is to grow, written at the one moment the file is small enough to
 * state it precisely. Nothing enforced it, and nothing enforced UX-DR34's or
 * UX-DR36's constraints on what the strings may say either — so the first
 * screen literal added out of turn, or the first `smjena` used for a shift
 * type, would land with no assertion in its way.
 *
 * Shaped after `test/key-hygiene.test.ts`: a small number of specific fears,
 * each with its own sweep, and a vacuous-pass guard so an unreadable or
 * restructured file cannot look compliant.
 *
 * When a story legitimately adds screen strings, the SANCTIONED_KEYS list is
 * what it updates — deliberately, in the same commit, which is the review
 * moment this exists to create. Story 1.1d did exactly that, and in doing so
 * had to split the list: the three-form ICU assertion below is a rule about
 * PLURALS, and appending `auth.heading` to a single list would have failed it
 * as a non-plural rather than checked it as a screen string.
 */

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const RESOURCE = join(repoRoot, 'apps', 'web', 'src', 'lib', 'i18n', 'locales', 'hr.json');

/** The two plural messages story 1.1c is permitted to ship (`EXPERIENCE.md:81`).
 *  Only these carry an ICU `plural` argument, so only these are checked for the
 *  three Croatian categories. */
const SANCTIONED_PLURAL_KEYS = [
  'count.days',
  'count.conflicts',
  // STORY 1.5a's FOUR, and they are the first plural messages in this file that
  // a screen actually renders — `count.days` and `count.conflicts` were
  // authored ahead of any surface that says them. The member list states a row
  // count and gives every filter option a count of its own (UX-DR19), and a
  // count in Croatian needs all three forms or the noun is wrong: `1 osoba`,
  // `3 osobe`, `5 osoba`, and `21 osoba` again — which `count === 1` gets wrong
  // at 21 and ICU gets right through `Intl.PluralRules`.
  //
  // They are here rather than in the screen list below because that list
  // asserts a plain string and would refuse an ICU argument; splitting them is
  // what makes each list check the thing it is for.
  //
  // STORY 7.13 replaced the four: the row count and the counted level options
  // became ONE summary line — `Prikazano: 15 osoba · 1 administrator ·
  // 1 zakazana promjena`, every count in all three forms and stated at zero —
  // and its form without the scheduled count while today is unknown. Each
  // option's count is `filter.personCount`, drawn beside its name.
  'ljudi.summary.full',
  'ljudi.summary.noStatus',
  // STORY 7.6: the unit beside a member's leave allowance on the phone's
  // stacked row, where no column heading stands above it — `1 dan god.`,
  // `2 dana god.`, `21 dan god.`. The figure itself is the cell's own.
  'ljudi.leaveUnit',
  // STORY 1.7a's TWO: the active teams' stated count and the archived group's,
  // both rendered at zero — `0 smjena` — and both ICU so `21 smjena` and
  // `22 smjene` come out right. No count is special-cased (DI-8).
  'smjene.count',
  'smjene.archivedCount',
  // STORY 1.8: how many people are on a team today, rendered at zero too —
  // `0 osoba`, `1 osoba`, `2 osobe`, `5 osoba`, `21 osoba`.
  'smjene.roster.count',
  // STORY 2.1b: how many hour bands the organization has, rendered at zero —
  // `0 pojaseva`, `1 pojas`, `2 pojasa`, `21 pojas`. Durations are NOT here:
  // `12 h` and `1 h 30 min` are units and take no plural.
  'organization.hourBands.count',
  // STORY 2.2b: how many shift types are in use, rendered at zero —
  // `0 tipova smjena`, `1 tip smjene`, `2 tipa smjene`, `21 tip smjene`.
  'rotation.shiftTypes.count',
  // STORY 2.3b: the cycle length under the pattern, rendered at zero —
  // `0 dana`, `1 dan`, `2 dana`, `21 dan`.
  'rotation.builder.cycleLength',
  // OWNER REQUEST: the preview's cycles choice, `1 ciklus`, `2 ciklusa`,
  // `5 ciklusa`.
  'rotation.builder.cycleCount',
  // STORY 2.5: the save's warnings — how many there are (`1 upozorenje`,
  // `2 upozorenja`, `5 upozorenja`), and the days of the next cycle with a
  // gap or a duplicate (`1 dan`, `2 dana`, `5 dana`).
  'rotation.builder.warnings.summary',
  'rotation.builder.warnings.coverageGap',
  'rotation.builder.warnings.duplicateCoverage',
  // A doubled type counts the teams on it, then names them.
  'rotation.builder.warnings.doubledType',
  // STORY 2.6: how many teams one saved change binds, in the history —
  // `1 smjena`, `2 smjene`, `5 smjena`. The builder's namespace may say the Team.
  'rotation.builder.history.teamCount',
  // STORY 3.5c: how many overrides wait for review after a rotation change —
  // `1 izmjena čeka`, `2 izmjene čekaju`, `5 izmjena čeka` — in the review and
  // in the save's confirmation.
  'rotation.builder.overrides.count',
  // STORY 5.5a: how many conflicts a rotation change would erase, in the
  // confirmation's title (`1 stavku`, `2 stavke`, `5 stavki koje čekaju
  // odluku`) and its lede, in the same three forms (story 9.1's wording).
  'rotation.builder.erasures.title',
  'rotation.builder.erasures.lede',
  // STORY 5.5a (review): what a guarded save removed, in its confirmation —
  // `Uklonjen 1 konflikt`, `Uklonjena 2 konflikta`, `Uklonjeno 5 konflikata`.
  'rotation.builder.erasures.removed',
  // STORY 5.5b: the same three counts for a calendar roster change — its
  // erasure confirmation's title and lede, and what a guarded write removed.
  'kalendar.detail.rosterChange.erasures.title',
  'kalendar.detail.rosterChange.erasures.lede',
  // A removal's lede, "… Prije uklanjanja odluči za svaki." (review).
  'kalendar.detail.rosterChange.erasures.ledeRemoval',
  'kalendar.detail.rosterChange.erasures.removed',
  // STORY 5.5f: the same counts for a calendar shift-type override — its
  // erasure confirmation's title, a set's and a removal's lede, and what a
  // guarded write removed.
  'kalendar.detail.override.erasures.title',
  'kalendar.detail.override.erasures.lede',
  'kalendar.detail.override.erasures.ledeRemoval',
  'kalendar.detail.override.erasures.removed',
  // STORY 7.9: *Što se mijenja*'s hours of a group of members — one member's,
  // or each of several, `svakome`.
  'kalendar.detail.preview.hours',
  // The day's unresolved conflicts' heading: `Konflikt` for one, `Konflikti` for several.
  'kalendar.detail.conflict.heading',
  // STORY 5.5g: the same three counts for cancelling a scheduled rotation
  // change — its erasure dialog's title and lede, and what a guarded cancel
  // removed.
  'rotation.builder.cancelScheduled.erasures.title',
  'rotation.builder.cancelScheduled.erasures.lede',
  'rotation.builder.cancelScheduled.erasures.removed',
  // STORY 5.5h: the same three counts for confirming or amending an override
  // in the builder's review — its erasure dialog's title and lede, and what a
  // guarded disposition removed. A confirm's and an amend's lede are two keys.
  'rotation.builder.overrides.erasures.title',
  'rotation.builder.overrides.erasures.ledeConfirm',
  'rotation.builder.overrides.erasures.ledeAmend',
  'rotation.builder.overrides.erasures.removed',
  // STORY 5.5e: the same three counts for the member page's team and status
  // cards — their erasure dialogs' title and lede, and what a guarded write
  // removed.
  'ljudi.erasures.title',
  'ljudi.erasures.lede',
  'ljudi.erasures.removed',
  // STORY 7.13c: the deactivation's consequence in numbers — the team's size
  // (`od 4 člana`, `od 5 članova`) and, with the month clause, the member's
  // duties left, the verb agreeing (`je to 1 smjena`, `su to 2 smjene`, `je to
  // 7 smjena`); without it, the size alone.
  'ljudi.status.deactivateConsequence',
  'ljudi.status.deactivateConsequenceTeam',
  // 0041: the pending leave requests a deactivation closes — `1 zahtjev`,
  // `2 zahtjeva`, `5 zahtjeva` — and that cancelling it does not reopen them.
  'ljudi.status.deactivateRequests',
  // STORY 21.11: the same requests a season's inactive versions close.
  'ljudi.season.requests',
  // STORY 11.2: people at work against Minimum Members, in the short-staffed
  // block and the resolution strip — `radi 1`, `rade 2`, `radi 5 od najmanje
  // 6`, and `ne radi nitko` at zero, the verb agreeing.
  'popunjenost.atWork',
  // STORY 4.1b: how many shifts the viewer works in the month and in each
  // band — `0 smjena`, `1 smjena`, `2 smjene`, `21 smjena` — and the note on
  // the ones with no times, shown only when there is one.
  'sati.shiftCount',
  'sati.untimed',
  // STORY 5.3d: the viewer's shifts in unresolved conflict on *Sati*, shown
  // only above 0 — `1 smjena`, `2 smjene`, `5 smjena čeka odluku`.
  'sati.conflicts',
  // STORY 21.13: a suggested floater's line with their shifts this month —
  // `Ana · 1 smjena`, `Ana · 3 smjene`, `Ana · 5 smjena`.
  'zaOdluku.resolution.suggestionsLine',
  // STORY 21.14: *Pokrij cijelo odsustvo* — the record's open shifts
  // (`1 smjena čeka odluku`, `3 smjene čekaju odluku`), the shifts the
  // floater takes (`1 smjenu`, `3 smjene`, `5 smjena`), the erasures' count,
  // and the queue's line once a whole leave is covered.
  'zaOdluku.cover.lede',
  'zaOdluku.cover.previewLede',
  'zaOdluku.cover.erasures',
  'zaOdluku.savedCover',
  // STORY 21.13: the *Zamjena* card's roles by count — `za posao` for one,
  // `za poslove` for more — and the same with roles the read lacks.
  'ljudi.floater.roles',
  'ljudi.floater.rolesPartlyUnknown',
  // STORY 7.14: the status line after a downloaded hours file — its name and
  // how many people it holds, `1 osobom`, `3 osobe`, `17 osoba`.
  'sati.organization.export.done',
  // STORY 7.5: the filter bar Kalendar and Sati share — a team's person
  // count (`4 osobe`), the summary line with no filter, a team, or a team and
  // a person (`17 osoba`, `4 osobe od 17`, `0 osoba`), and the sheet's
  // `Prikaži 1 osobu`, `Prikaži 4 osobe`, `Prikaži 17 osoba`.
  'filter.personCount',
  'filter.summary.all',
  'filter.summary.team',
  'filter.summary.both',
  // STORY 5.1c: the leave card's three day counts that are a sentence of their
  // own — the preview's over-balance note and the two lines a landed save
  // shows — each carrying a number that may be negative (`−2 dana`) — and the
  // part of a range crossing the leave year's edge charged to this year. The
  // bare figures render through `count.days`.
  'ljudi.leaveRecord.exceeds',
  'ljudi.leaveRecord.costInYear',
  'ljudi.leaveRecord.saved',
  'ljudi.leaveRecord.savedExceeds',
  // STORY 5.2b: the line a landed amend shows, with what the new range cost.
  // Its over-balance warning is 5.1c's `savedExceeds`.
  'ljudi.leaveRecord.amended',
  // STORY 5.3b: the conflicts queue's count, always shown — `0 čeka
  // odluku` included (UX-DR20; story 9.1's wording). Its own key rather than
  // `count.conflicts`, because the verb agrees in all three forms.
  'zaOdluku.count',
  // STORY 7.16: the Odlučeno tab's count, always shown — `0 odlučenih stavki`
  // included — with the adjective agreeing as the queue's does.
  'zaOdluku.resolved.count',
  // STORY 7.15: the overview's summary line — how many people are shown, and
  // the days they used in total, each in its three forms.
  'godisnji.overview.summary',
  // STORY 9.3: the request form's in-year charge and its over-balance note,
  // each in its three forms, as the admin's leave dialog states them.
  'godisnji.request.costInYear',
  'godisnji.request.exceeds',
  // STORY 5.4b: the resolution screen's four counts — the way back's
  // `Za odluku · 7 čeka odluku`, the causing record's cost in days, the
  // coverage term's roster (`3 od 4 člana`, `od 5 članova`), and the balance
  // the decision leaves (`16 dana preostalo`).
  'zaOdluku.resolution.back',
  'zaOdluku.resolution.leave',
  'zaOdluku.resolution.coverage',
  'zaOdluku.resolution.balance',
  // STORY 5.4d: what the third card gives back to the balance, `+1 dan`.
  'zaOdluku.resolution.balanceGained',
  // D726: the days before the conflict a later start drops, named on the
  // third card — `za 1 dan`, `za 2 dana`, `za 5 dana`.
  'zaOdluku.resolution.amendDrops',
  // LEAVE IN DAYS (2026-10-10): the first two cards' leave term, the day
  // the decision charges (`1 dan odsutnosti`), where it said hours.
  'zaOdluku.resolution.daysAsLeave',
  // SINCE STORY 6.3: an admin's Danas — how many of the unresolved conflicts are
  // past (`1 na datum koji je prošao`, `3 na datume koji su prošli`), and how
  // many of a shift's roster are present (`3 od 4 člana`, `5 od 5 članova`).
  'danas.admin.needsYou.pastLine',
  'danas.admin.coverage.members',
  // STORY 11.4: *Premalo ljudi*'s count (`1 smjena`, `2 smjene`, `5 smjena`
  // ovaj tjedan) and its calm line at zero, naming the minimum (`najmanje 3
  // čovjeka`, `najmanje 5 ljudi`).
  'danas.admin.shortStaffed.count',
  'danas.admin.shortStaffed.calm',
  // STORY 7.12: the leave dialog's conflict preview — how many conflicts a
  // save creates and where each is resolved, an amend's cleared, kept and new
  // groups, and the conflicts a removal clears.
  'ljudi.leaveRecord.conflictsCreated',
  'ljudi.leaveRecord.conflictsWhere',
  'ljudi.leaveRecord.conflictsCleared',
  'ljudi.leaveRecord.conflictsKept',
  'ljudi.leaveRecord.conflictsNew',
  'ljudi.leaveRecord.removeClears',
  // STORY 12.4: the swap approval's erasure confirmation — its title and
  // lede, how many items waiting for a decision the swap would erase.
  'zaOdluku.swap.erasures.title',
  'zaOdluku.swap.erasures.lede',
  // STORY 13.4: the carry-over fact and its saved line, `Najviše 1 dan`,
  // `Najviše 5 dana`.
  'organization.carryOverFact',
  'organization.carryOverStatusSet',
  // STORY 13.4b: the carried line (pending, lapsed, kept), the member card's
  // carried figure, the overview cell's verb and lapsed count, the summary's
  // carried sum, and the warning when the carried days expire first.
  'godisnji.carried.pending',
  'godisnji.carried.lapsed',
  'godisnji.carried.kept',
  'godisnji.carriedDays.pending',
  'godisnji.carriedDays.lapsed',
  'godisnji.carriedDays.kept',
  'godisnji.overview.carriedCell.pending',
  'godisnji.overview.carriedCell.lapsed',
  'godisnji.overview.summaryCarried',
  'godisnji.expiryExceeds',
  // STORY 14.2: *Povijest promjena*'s summary line and a chip option's count
  // (`1 promjena`, `3 promjene`, `5 promjena`).
  'history.summary',
  'history.count',
  // STORY 14.3: the status line after a downloaded history PDF — its name and
  // how many changes it holds, `1 promjenom`, `3 promjene`, `5 promjena`.
  'history.export.done',
  // EPIC 14 RETRO A9: the history PDF's refusal of more changes than one file
  // takes — `prikazana je 2.001 promjena`, `… 2.002 promjene`, `… 4.500 promjena`.
  'history.export.tooLarge',
  // EPIC 14 RETRO A4: a rotation pattern in the history, by its steps —
  // `1 korak: Dan`, `2 koraka: Dan i Noć`, `5 koraka: …`.
  'history.value.rotationPattern',
  // STORY 18.4: the loan dialog's warning of dates the member is inactive on —
  // `1 dan`, `3 dana`, `5 dana`.
  'loans.inactive',
  // STORY 19.4: the setup frame, step 7 and the Danas card.
  'onboarding.rotation.typesCount',
  'onboarding.done.left',
  'onboarding.done.leftNoCard',
  'onboarding.done.hourBandsCount',
  'onboarding.done.teamsCount',
  'onboarding.done.shiftTypesCount',
  'onboarding.done.membersCount',
  'onboarding.card.title',
  // STORY 22.3: how many shift types *Moje smjene* saved at once, and the part saved before a refusal.
  'mojTurnus.types.saved',
  'mojTurnus.types.savedPart',
  // STORY 21.4: a grid save in the history (`Ručni raspored: 3 dana`) and its
  // disclosure (`Prikaži 3 dana`); *Ručni raspored*'s selection action, the
  // picker's title, the save bar's count and saved line, *Što se mijenja*'s
  // lede and its erasure count.
  'history.planned',
  'history.plannedDays',
  'rucniRaspored.edit',
  'rucniRaspored.picker.title',
  'rucniRaspored.bar.count',
  'rucniRaspored.bar.saved',
  'rucniRaspored.preview.lede',
  'rucniRaspored.preview.erasures',
  // STORY 21.17: *Blagdani*'s import count, the import's lede, the past dates'
  // warning and the erasure count.
  'organization.holidays.imported',
  'organization.holidays.preview.ledeImport',
  'organization.holidays.preview.pastNote',
  'organization.holidays.preview.erasures',
  'organization.holidays.preview.pastNotPreviewed',
  // STORY 21.5: what a fill or copy put into the draft, and what it left out.
  'rucniRaspored.plan.placed',
  'rucniRaspored.plan.skipped',
];

/** The flat screen strings the application is permitted to ship, by the story
 *  that earned each of them: 1.1d's sign-in screen, 1.3b's refusals and
 *  organization prompt, the navigation shell's eight `nav.*` destination
 *  labels, 1.4a's settings surface, 1.4b's logo, and the navigation chrome's
 *  four. Nothing else in the tree may add a key without editing this list, which
 *  is the point: the list IS the review moment, and a story that grows the
 *  resource file has to grow this in the same commit.
 *
 *  NO TOTAL IS WRITTEN HERE ANY MORE. This comment said "thirty-three" against
 *  forty entries, which is the failure mode of a count kept in prose beside the
 *  thing it counts — it is never wrong at a moment anybody is reading it, and it
 *  is stale by the next commit. The exhaustive set comparison below is the count,
 *  and it is the one that fails. */
const SANCTIONED_SCREEN_KEYS = [
  'auth.heading',
  'auth.username',
  // STORY 22.7: personal first. The member form's username label beside the
  // segment, the personal form's address label, and the segmented control's
  // name and its two segments.
  'auth.usernameOnly',
  'auth.email',
  'auth.mode.label',
  'auth.mode.personal',
  'auth.mode.member',
  'auth.password',
  'auth.submit',
  // STORY 7.7: the button's label while signing in, the password toggle's name,
  // and the forgotten-password disclosure's trigger and panel.
  'auth.pending',
  'auth.passwordShow',
  'auth.forgot.trigger',
  'auth.forgot.heading',
  'auth.forgot.body',
  // Retro 10 A5: the offer a signed-in visitor gets on another
  // organization's sign-in link — its heading, its text naming both, switch
  // (and its in-flight label), stay, and the sign-out refusal.
  'auth.switch.heading',
  'auth.switch.body',
  'auth.switch.switch',
  'auth.switch.pending',
  'auth.switch.stay',
  'auth.switch.error',
  // Two, not three. A wrong organization (story 7.7), a wrong password, an
  // unknown username and a deactivated account share `auth.error.credentials`: a third message would tell an
  // anonymous caller which usernames exist in an organization, which is the
  // enumeration oracle story 1.3b refused a resolution RPC for.
  'auth.error.credentials',
  'auth.error.unavailable',
  // STORY 7.7: the organization is a field of the one sign-in form — its
  // label, the URL slug row's `Promijeni` and its accessible name, and the
  // field's two hints and its placeholder. The separate prompt's heading and button went with it.
  'auth.organization.label',
  'auth.organization.change',
  'auth.organization.changeLabel',
  'auth.organization.remembered',
  'auth.organization.hint',
  'auth.organization.placeholder',
  // VISUAL REFRESH A's three: the sign-in brand panel's product name, headline
  // and subline, rendered around the sign-in form from `lg` up.
  'auth.brand.name',
  'auth.brand.headline',
  'auth.brand.subline',
  // STORY 7.8: the first sign-in's set-password step — its heading and lede,
  // the two fields, the two live checks and their met / not-yet words, the
  // submit and its in-flight label, `Odjava`, and the six refusals.
  'auth.setPassword.heading',
  'auth.setPassword.lede',
  'auth.setPassword.password',
  'auth.setPassword.repeat',
  'auth.setPassword.ruleLength',
  'auth.setPassword.ruleMatch',
  'auth.setPassword.ruleMet',
  'auth.setPassword.ruleUnmet',
  'auth.setPassword.submit',
  'auth.setPassword.pending',
  'auth.setPassword.signOut',
  'auth.setPassword.error.tooShort',
  'auth.setPassword.error.mismatch',
  'auth.setPassword.error.same',
  'auth.setPassword.error.unavailable',
  'auth.setPassword.error.notContinued',
  'auth.setPassword.error.signOut',
  // The 7.8 review: the token was refused after the password landed.
  'auth.setPassword.error.signInAgain',
  // NO `home.*` KEY, and there is no screen at `/` for one to belong to: it is
  // a redirect-only route. This list is an EQUALITY assertion, so a key added
  // to `hr.json` for a screen that does not render is refused here.
  // The eight destination labels, added by the navigation shell's route
  // skeleton. EIGHT, not nine: `Sati` appears in both UX-DR31's member list and
  // UX-DR32's admin list and is one destination with role-scoped content
  // (human decision, 2026-09-04). There is still no `nav.odjava`, and there is
  // still not meant to be one — the chrome's exit ships as `shell.signOut`
  // below, because this namespace is DESTINATIONS and the exit is an action
  // rather than a place. `apps/web/src/features/navigation/utils/destinations.test.ts` holds
  // the two apart by comparing every `nav.*` key to the eight exactly.
  'nav.danas',
  'nav.kalendar',
  'nav.sati',
  'nav.godisnji',
  'nav.zaOdluku',
  'nav.ljudi',
  // STORY 14.2: the ninth destination.
  'nav.povijestPromjena',
  'nav.postavkeRotacije',
  'nav.organizacija',
  'notFound.heading',
  'notFound.back',
  // A148 — the root route's error screen: that something failed, and a retry.
  // Nothing more specific, so no message or code ever reaches the screen.
  'error.heading',
  'error.lede',
  'error.retry',
  // Story 1.4a — the organization settings surface. FIVE labels, one per
  // editable field, and no sixth: the slug is never editable (AD-12 builds every
  // sign-in address from it), the locale is a hard-coded constant so a control
  // over it would change nothing on screen, and the logo and accent are part B.
  //
  // There is deliberately NO `organization.heading`. The screen's `<h1>` is
  // `nav.organizacija` — the destination's own name, which is what the screen
  // IS — so a heading key here would be the same word authored twice and one of
  // the two would be a string nobody renders.
  'organization.name',
  'organization.timezone',
  // DESIGN REFRESH C: the legend over the day and month, which keep their own
  // keys as the two selects' labels. The organization type left the form.
  'organization.leaveYearStart',
  'organization.leaveYearStartMonth',
  'organization.leaveYearStartDay',
  // Story 1.4b — the organization logo. TWO, and neither of them announces an
  // absence: `organization.logo` names the thing, `organization.logoChoose` is
  // the action. There is deliberately no key for "this organization has no
  // logo": the voice rule states the fact rather than the absence, so the empty
  // case is a neutral mark carrying the organization's name as its accessible
  // name and no sentence at all. `Nema` is banned outright in
  // `test/localization-applied.test.ts`, so a key worded that way would fail
  // there as well as here.
  'organization.logo',
  'organization.logoChoose',
  // Story 1.4c — the lockup and the accent. SEVEN, and not one of them
  // announces an absence.
  //
  // `organization.lockup` is the accessible name the lockup falls back to when
  // the organization's own name is blank — `0002:72` makes that unreachable
  // from the database, but an empty accessible name on a `role="img"` is an
  // element a screen reader announces as nothing at all. It replaces the
  // settings surface's borrowed `nav.organizacija` for that job, because the
  // lockup now renders in the chrome too and "Organizacija" there would name
  // the destination rather than the thing on screen.
  'organization.lockup',
  // The accent control's own label, and then FIVE option names — four curated
  // accents plus no accent. They are names for COLOURS and not for the absence
  // of one: `Neutralna` states what the untinted shell is, where `Nema
  // naglaska` would state what it lacks. `Nema` is banned outright in
  // `test/localization-applied.test.ts`, so a key worded that way would fail
  // there as well as here.
  //
  // FIVE, AND NEVER SIX, is the thing this list is really holding: the option
  // names, `0006`'s check constraint, the tokens in `index.css` and the pairs
  // in `test/theme-contrast.test.ts` are four places one accent exists, and
  // `apps/web/src/features/organization/utils/accent.test.ts` refuses them apart. Adding a
  // fifth accent means editing all four in one commit — which is the review
  // moment, and it is deliberately not cheap.
  'organization.accent',
  'organization.accentNone',
  'organization.accentBlue',
  'organization.accentGreen',
  'organization.accentAmber',
  'organization.accentViolet',
  // MEMBER RANK: the fire-rank setting's label and its two states, which are
  // also its status line.
  'organization.fireRanks',
  'organization.fireRanksOff',
  'organization.fireRanksOn',
  // and its status line, which names the setting it is about.
  'organization.fireRanksStatusOff',
  'organization.fireRanksStatusOn',
  // The two words this story EARNS. Both were asserted absent from every built
  // chunk until now (`test/localization-applied.test.ts`), and both move from
  // that ban into the count sweep in the same commit — the stronger of the two
  // claims: absence said nothing may say the word, a count says `hr.json` is the
  // only thing that may.
  'organization.save',
  'organization.cancel',
  // FOUR refusals, and the partition is the point. A policy refusal, a blank
  // name, some other shape on the table and a service failure are four different
  // things to do next, so collapsing them would cost an action — unlike
  // `auth.error.credentials`, where three refusals share one message precisely
  // so an anonymous caller learns nothing.
  'organization.error.refused',
  'organization.error.name',
  // 0036: the one maximum name length, named.
  'organization.error.nameTooLong',
  'organization.error.invalid',
  // FIVE MORE from story 1.4b, and the partition is the point again. The
  // storage layer refuses in five distinguishable ways — a refused write, a
  // read that reaches nothing, the
  // bucket's size bound, the bucket's type allowlist, and the service failing —
  // and every one of them is a different thing to do next: ask for the rights,
  // shrink the file, export it differently, try again. Two of them NAME A
  // NUMBER or a list, because the bound is the bucket's (`0005`) and repeating
  // it is the only way the person can act on it.
  'organization.error.logoRefused',
  // A SEPARATE MESSAGE from the refusal above, and the separation is the
  // finding it closes: `logoRefused` says an administrator's rights are needed
  // to CHANGE the logo, which is false of a member whose READ was hidden or
  // whose reference resolved to nothing. Two populations, two messages.
  'organization.error.logoUnreadable',
  'organization.error.logoTooLarge',
  'organization.error.logoType',
  'organization.error.logoUnavailable',
  'organization.error.unavailable',
  // Story 1.5a — the member list. ELEVEN plain strings, plus the four counted
  // ones in the plural list above.
  //
  // There is deliberately NO `ljudi.heading`. The screen's `<h1>` is
  // `nav.ljudi` — the destination's own name, which is what the screen IS — so
  // a heading key here would be the same word authored twice, exactly as the
  // settings surface argues.
  //
  // `ljudi.caption` is the TABLE's accessible name and not the screen's: a
  // `<table>` with no caption is announced as "table" and nothing else, and a
  // screen reader user arriving at one wants to know what it lists before they
  // start moving through its cells.
  'ljudi.caption',
  'ljudi.search',
  // FOUR COLUMN HEADINGS and no fifth. `members` carries no `team_id` until
  // story 1.7, hours are epic 4, and active state is versioned (AD-2) and
  // marked in words inside the name cell by story 1.6 — so a fifth heading
  // here would be a later story's work arriving without that story's review.
  //
  // `ljudi.role` is rendered TWICE, as the column's heading and as the level
  // filter's own label, and that is one key rather than two on purpose: the
  // control filters exactly what the column shows, and two words for one thing
  // is two things to a reader.
  'ljudi.name',
  'ljudi.email',
  'ljudi.role',
  'ljudi.leave',
  // TWO LEVELS, and both are NAMES rather than a name and its absence. They are
  // the exhaustive mapping `memberLevelMessageKey` runs, which is what keeps an
  // unrecognised level from rendering as `Član`.
  'ljudi.admin',
  'ljudi.member',
  // TWO REFUSALS, and neither says what a refusal on this surface must never
  // say. `/ljudi` is reachable only through a guard that has already read this
  // session's level and found it to be an administrator's, so
  // `organization.error.refused`'s wording — "za izmjene trebaš ovlasti
  // administratora" — would be false on the one path that reaches the screen.
  // They state what happened instead.
  'ljudi.error.refused',
  'ljudi.error.unavailable',
  // STORY 7.13: the member list's chips. Razina's text (chosen or `sve`), its
  // ✕, picker and sheet heading, and its every-level option; Status's text,
  // ✕ and picker (its heading is the status column's); the status options'
  // names and the chip's lowercase values; and the pending mark a team chip
  // reads before the answer names its team. The reset is `filter.clear`.
  'ljudi.chip.level',
  'ljudi.chip.levelAll',
  'ljudi.chip.status',
  'ljudi.chip.removeLevel',
  'ljudi.chip.removeStatus',
  'ljudi.chip.levelPicker',
  'ljudi.chip.statusPicker',
  'ljudi.chip.levelHeading',
  'ljudi.chip.allLevels',
  'ljudi.chip.pending',
  'ljudi.directory.lede',
  'ljudi.directory.search',
  'ljudi.directory.own',
  'ljudi.directory.noMatch',
  'ljudi.directory.clear',
  'ljudi.directory.noTeams',
  'ljudi.directory.unavailable',
  'ljudi.directory.retry',
  'ljudi.statusFilter.active',
  'ljudi.statusFilter.inactive',
  'ljudi.statusFilter.all',
  'ljudi.statusValue.active',
  'ljudi.statusValue.inactive',
  'ljudi.statusValue.all',
  // The two member forms. TWENTY strings the screens render and TWELVE
  // refusals the write path maps to, and the partition is the point in both
  // halves. Twelve of the twenty are story 1.5b's; the other eight and the
  // twelfth refusal are the admin-issued reset, which is the second half of
  // story 1.5's acceptance clause 1 rather than story 1.6's.
  //
  // There is deliberately no `ljudi.form.name`, `ljudi.form.email`,
  // `ljudi.form.role` or `ljudi.form.leave`: the four fields are the four
  // COLUMNS of the list, and a form labelling the same thing with a second word
  // would be two words for one thing — the argument `ljudi.role` already makes
  // about being both a heading and the filter's label. `ljudi.form.username` is
  // the one field with no column, because `0007`'s username renders in no
  // column (`apps/web/src/features/members/services/list.ts`).
  'ljudi.form.newHeading',
  'ljudi.form.add',
  // The row action's name INTERPOLATES the member it acts on, which is why it
  // is the one key in this file carrying an ICU argument that is not a plural:
  // several hundred rows each announcing the same three words is several
  // hundred controls a screen-reader user cannot tell apart. The name is data,
  // and data is never a key.
  'ljudi.form.edit',
  'ljudi.form.actions',
  'ljudi.form.back',
  'ljudi.form.username',
  // `Spremi` and `Odustani` a SECOND time, in their own namespace rather than
  // borrowed from `organization.*`. The count sweep in
  // `test/localization-applied.test.ts` reads both sides off `hr.json`, so two
  // occurrences move both sides at once; what a borrowed key would cost is the
  // ability to reword one surface's action without rewording the other's.
  'ljudi.form.save',
  'ljudi.form.cancel',
  // The one-showing credential panel. THREE strings, and not one of them is the
  // password: that is data, generated in `admin-auth` and never authored.
  // STORY 7.13b: the add dialog's second step names whom and which username
  // (`Račun je izrađen: {name} · {username}`, data in apposition), says the
  // person has no team yet, and offers the next two steps.
  'ljudi.form.createdFor',
  'ljudi.form.noTeam',
  'ljudi.form.again',
  'ljudi.form.openPage',
  // The username's hint: suggested from the name, no space and no `@`.
  'ljudi.form.usernameHint',
  // THE EDIT FORM'S ONLY CONFIRMATION. Its fields are uncontrolled and remount
  // to the values they were just saved with, so without this a successful save
  // is visually identical to a press that did nothing — on the one surface
  // whose whole job is changing a record.
  'ljudi.form.saved',
  'ljudi.form.credential',
  'ljudi.form.credentialOnce',
  // STORY 7.8: `Kopiraj` beside the one-time password, and its two outcomes.
  // The reset's own write-it-down line, naming the NEXT sign-in.
  'ljudi.form.resetCredentialOnce',
  'ljudi.form.copy',
  'ljudi.form.copied',
  'ljudi.form.copyFailed',
  // THE ADMIN-ISSUED RESET'S SEVEN, and they are seven rather than two because
  // the reset is a two-step confirmation whose panel has to be closable.
  //
  // The OFFER and the CONFIRM both interpolate the member, which makes them the
  // second and third keys in this file carrying an ICU argument that is not a
  // plural — for the reason `ljudi.form.edit` carries one: a control that
  // replaces somebody's credential may not be indistinguishable from the same
  // control on another person's screen.
  'ljudi.form.reset',
  'ljudi.form.resetPrompt',
  'ljudi.form.resetConfirm',
  // `Odustani` is NOT reused for this one. The form's cancel restores the
  // fields; this one abandons a confirmation, and two controls on one screen
  // reading the same word are two controls a person cannot tell apart.
  'ljudi.form.resetCancel',
  'ljudi.form.resetIssued',
  // ITS OWN LABEL, never `ljudi.form.credential` — "Početna lozinka" is an
  // INITIAL credential, and a reset is precisely the case where there already
  // was one. `ljudi.form.credentialOnce` IS shared, because "write it down,
  // it cannot be shown again" is the same sentence about the same fact.
  'ljudi.form.resetCredential',
  // THE ONLY WAY OUT OF THE SHOWN PANEL, and therefore the only thing that
  // makes a second reset possible at all.
  'ljudi.form.resetDismiss',
  // TWELVE refusals from story 1.5 (story 1.6's three are marked where they
  // sit), and the partition costs nothing it should not. A policy
  // refusal, a bad value, a taken username, a malformed username, an id that
  // reaches nobody, a rename that did not apply, a rename that could not be
  // undone, a PASSWORD that did not change, an account left without a row, the
  // last administrator, and a service failure are eleven different things to do
  // next — and `saved` is the twelfth because it is not a failure at all: it is
  // the half of a partial save that says what DID land, rendered beside
  // whichever of the other eleven says what did not.
  //
  // `resetNotApplied` is its own sentence rather than the service fallback
  // because this surface is the ONLY recovery an account with no email address
  // has: whether the credential moved at all is the fact an admin needs before
  // they read anything out to anybody.
  'ljudi.form.error.refused',
  'ljudi.form.error.invalid',
  'ljudi.form.error.nameTooLong',
  'ljudi.form.error.usernameTaken',
  'ljudi.form.error.usernameInvalid',
  // STORY 19.2 (0068): an email identity's username is not renamed.
  'ljudi.form.error.signInIsEmail',
  // STORY 22.1 (0086): a personal account holds one person.
  'ljudi.form.error.personalAccountSingle',
  'ljudi.form.error.unknown',
  'ljudi.form.error.notApplied',
  'ljudi.form.error.unsettled',
  'ljudi.form.error.resetNotApplied',
  'ljudi.form.error.stranded',
  'ljudi.form.error.lastAdmin',
  // STORY 1.6's SEVEN refusals, each a different thing to do next: choose a
  // date that is not in the past, stop trying on your own row (any change to
  // one's own status, not only a deactivation), choose a date that has no
  // version yet, choose one after the latest change, notice the member already
  // has that status, stop trying to cancel a change that has already happened,
  // and look again at a status that changed underneath the screen. The
  // last-admin refusal is NOT an eighth — a change
  // that would leave no active admin is Q6 reached another way, and it says
  // the sentence `lastAdmin` already says.
  'ljudi.form.error.statusPast',
  'ljudi.form.error.statusSelf',
  'ljudi.form.error.statusTaken',
  'ljudi.form.error.statusOrder',
  'ljudi.form.error.statusUnchanged',
  'ljudi.form.error.statusInEffect',
  'ljudi.form.error.statusStale',
  'ljudi.form.error.unavailable',
  'ljudi.form.error.saved',
  // MEMBER RANK: the rank control's label, no rank, a code this build lacks,
  // and the eleven fixed rank names, lowercase because they read as a noun
  // phrase beside a name.
  'ljudi.rank.label',
  'ljudi.rank.none',
  'ljudi.rank.unknown',
  'ljudi.rank.trainee',
  'ljudi.rank.firefighter',
  'ljudi.rank.firefighter1',
  'ljudi.rank.nco',
  'ljudi.rank.nco1',
  'ljudi.rank.seniorNco',
  'ljudi.rank.seniorNco1',
  'ljudi.rank.officer',
  'ljudi.rank.officer1',
  'ljudi.rank.seniorOfficer',
  'ljudi.rank.seniorOfficer1',
  // STORY 1.6's STATUS BLOCK, TWENTY-ONE. The list's two markers, which
  // INTERPOLATE the name they sit beside, because an inactive member is marked
  // in words and never by colour alone — one for inactive today, one, in the
  // future tense, for a deactivation already scheduled. On the edit screen:
  // today's status in the present, the scheduled change in the future, the
  // date control's label, the offer, its prompt and its confirmation for each
  // of the three changes — naming the member, for the reason the reset's do,
  // with a present and a future prompt for the two that take a date — the
  // confirmation's cancel, which is NOT `Odustani` for the reason
  // `ljudi.form.resetCancel` is not, and the confirmation that a change landed.
  //
  // VISUAL REFRESH B: the two list markers no longer interpolate the name.
  // They render as a badge BESIDE the name, whose text carries the meaning.
  // The scheduled one reads `Neaktivno od {date}`, with no gendered predicate,
  // because it sits beside names of every gender with no subject of its own.
  // The separator is visually hidden and read before the badge, so a screen
  // reader announces the name and the marker as two things.
  //
  // STORY 7.13: the two name markers gave way to the status COLUMN's four
  // facts — `Aktivno`, `Neaktivno`, and a scheduled change either way,
  // `Od {date}: neaktivno|aktivno`, its date as `05.10.`. The separator stays
  // for the team cell's scheduled-move marker.
  'ljudi.status.cellActive',
  'ljudi.status.cellInactive',
  'ljudi.status.cellFromActive',
  'ljudi.status.cellFromInactive',
  'ljudi.status.separator',
  'ljudi.status.active',
  'ljudi.status.inactiveFrom',
  'ljudi.status.scheduledInactive',
  'ljudi.status.scheduledActive',
  'ljudi.status.date',
  'ljudi.status.deactivate',
  'ljudi.status.reactivate',
  'ljudi.status.withdraw',
  'ljudi.status.deactivatePrompt',
  'ljudi.status.deactivatePromptFuture',
  'ljudi.status.reactivatePrompt',
  'ljudi.status.reactivatePromptFuture',
  'ljudi.status.withdrawPrompt',
  'ljudi.status.deactivateConfirm',
  'ljudi.status.reactivateConfirm',
  'ljudi.status.withdrawConfirm',
  'ljudi.status.cancel',
  'ljudi.status.saved',
  // STORY 21.11: *Sezona* — the status card's season dialog and *Nova osoba*'s optional season.
  'ljudi.season.heading',
  'ljudi.season.action',
  'ljudi.season.open',
  'ljudi.season.lede',
  'ljudi.season.start',
  'ljudi.season.end',
  'ljudi.season.hint',
  'ljudi.season.planHeading',
  'ljudi.season.rowActive',
  'ljudi.season.rowInactive',
  'ljudi.season.save',
  'ljudi.season.cancel',
  'ljudi.season.saved',
  'ljudi.season.addLegend',
  'ljudi.season.addHint',
  'ljudi.season.addUnsaved',
  'ljudi.season.error.dates',
  'ljudi.season.error.past',
  'ljudi.season.error.scheduled',
  'ljudi.season.error.order',
  'ljudi.season.error.tooLate',
  'ljudi.season.error.self',
  'ljudi.season.error.stale',
  'ljudi.season.error.lastAdmin',
  'ljudi.season.error.unavailable',
  // The navigation chrome, part B — FOUR, and each one is a string that had no
  // surface to live on until this commit.
  //
  // `shell.menu*` names the sidebar's collapse. The control shows a glyph
  // (human decision 2026-09-25), and these words are its `aria-label` and
  // `title`, so the name can still be read and spoken.
  'shell.navigation',
  // TWO names for one control, because a disclosure's name should say which
  // state the press produces. `aria-expanded` carries the state to assistive
  // technology and to nobody else, so a toggle reading the same in both
  // directions is a control whose effect a sighted person has to discover by
  // pressing it.
  'shell.menuShow',
  'shell.menuHide',
  // THE WORD THIS STORY EARNS, and the one the whole file was holding in
  // reserve. It shipped as the imperative `Odjavi se` and became the noun
  // `Odjava` on 2026-09-25 (human decision): the exit sits beside an icon at
  // the foot of the navigation and reads as its last entry.
  'shell.signOut',
  // THE THEME CONTROL (human decision 2026-09-25, reversing UX-DR2). A glyph
  // whose name — `aria-label` and `title` — states the CURRENT preference, one
  // key per value. Since story 7.3 it is one shape, a segmented pill whose
  // group name is this one word, in the profile menu and the *Više* sheet.
  'shell.theme.label',
  'shell.theme.system',
  'shell.theme.light',
  'shell.theme.dark',
  // STORY 7.3: the phone bar's *Više* and the sheet it opens. Its name (the
  // button's word and the sheet's label), the sheet's close, the three group
  // headings (Pregled: destinations every role reaches; Postavke: admin-only;
  // Prikaz: the theme), and the "role · organization" line under the person.
  'shell.more',
  'shell.moreClose',
  'shell.moreGroup.everyone',
  'shell.moreGroup.adminOnly',
  'shell.moreGroup.display',
  'shell.identity',
  // The 7.3 mockup's sheet copy (frames B and D): the current row's "Ovdje si",
  // a one-line description per destination key (Epics 8.4, 10.3 and 14.2 add
  // rows, so every destination has one), and the place *Više* names under its
  // label where the destination's own label is too long for the cell.
  'shell.moreHere',
  'shell.description.danas',
  'shell.description.kalendar',
  'shell.description.sati',
  'shell.description.godisnji',
  'shell.description.zaOdluku',
  'shell.description.ljudi',
  'shell.description.povijestPromjena',
  'shell.description.postavkeRotacije',
  'shell.description.organizacija',
  'shell.place.postavkeRotacije',
  // TWO refusals, and the partition is the point in one direction and the
  // collapse in the other. A role that cannot be read, one that reaches no row
  // and one this build does not recognise are three CODES
  // (`apps/web/src/features/navigation/services/role.ts`) and one message, because none of the
  // three leaves the person anything to do but try again — the unrecognised
  // value is logged, where it can be acted on, rather than rendered. The
  // sign-out failure stays its own message because it is a different action:
  // folded together, a refused press would report itself as a navigation
  // problem and leave somebody on a shared device believing they had signed
  // out.
  // The action beside the message rather than inside it. A role read that failed
  // resolves as DATA, so TanStack Query files it as settled and nothing retries
  // it — which made `…Pokušaj ponovno.` an instruction with nothing on screen
  // that could carry it out. The sentence lost those two words when the control
  // gained them.
  'shell.retry',
  // STORY 8.4: *Instaliraj* in the *Više* sheet and the profile menu, and
  // the Share → Add to Home Screen steps it reveals on iOS.
  'shell.install',
  'shell.installIosSteps',
  'shell.error.destinations',
  'shell.error.signOut',
  // STORY 1.7a: the two team screens. The namespace is `smjene`, never
  // `smjena` — `Smjena` means Team only, and the key names the list. A refused
  // save names its problem: an empty name, a name another team in use carries,
  // and a screen the database no longer matches are three sentences, not one.
  // DESIGN REFRESH C: the member list's lede; the new member screen's lede and
  // aside; the two sections both member forms are split into.
  'ljudi.form.newLede',
  // The member edit screen's card for the status.
  'ljudi.status.heading',
  // The member list's marker for a scheduled team change, in the team cell.
  'smjene.membership.markerMove',
  'smjene.membership.markerNone',
  'smjene.membership.markerChange',
  'smjene.heading',
  // DESIGN REFRESH C: the lede, the add dialog (open, heading, close, cancel),
  // the table's actions head, and the archive offer's short word. The link
  // back left the edit screen, which is a dialog over the list now.
  'smjene.lede',
  'smjene.open',
  'smjene.addHeading',
  'smjene.close',
  'smjene.cancel',
  'smjene.actions',
  'smjene.archiveShort',
  'smjene.activeHeading',
  'smjene.name',
  'smjene.add',
  'smjene.created',
  'smjene.edit',
  'smjene.view',
  'smjene.editHeading',
  'smjene.viewHeading',
  'smjene.save',
  'smjene.saved',
  'smjene.archivedDone',
  'smjene.archive',
  'smjene.archivePrompt',
  'smjene.archiveConfirm',
  'smjene.archiveCancel',
  'smjene.archivedNote',
  'smjene.error.unavailable',
  'smjene.error.empty',
  'smjene.error.tooLong',
  // 0076 (epic 17 retro A4): a line break or another control character
  // inside a team's name, which would reach an email's subject.
  'smjene.error.control',
  'smjene.error.taken',
  'smjene.error.stale',
  'smjene.error.refused',
  'smjene.error.invalid',
  'smjene.error.saveUnavailable',
  'smjene.error.unknown',
  // STORY 1.7b: an archive of a team somebody is on today, or is scheduled
  // onto, is refused and says so.
  'smjene.error.inUse',
  // STORY 1.7b: team membership on the member list and edit screens. Under
  // `smjene.membership.*` so the one namespace that may say the Team holds
  // them; "no team" is `Bez smjene`, positive words, never `Nema`.
  'smjene.membership.column',
  'smjene.membership.none',
  // STORY 7.13: the Smjena chip's every-team option on *Ljudi*, its count beside it.
  'smjene.membership.allTeams',
  'smjene.membership.current',
  // TEAM POSITION: the team today and the scheduled change, each with the
  // position it is held in.
  'smjene.membership.currentPosition',
  'smjene.membership.scheduled',
  'smjene.membership.scheduledPosition',
  // and a scheduled change that keeps the team: by position, or neutral while
  // positions are off, never as a move onto the team the member is on.
  'smjene.membership.scheduledPositionOnly',
  'smjene.membership.scheduledChange',
  'smjene.membership.scheduledNone',
  'smjene.membership.team',
  'smjene.membership.date',
  'smjene.membership.move',
  // The erasure dialog's save for a move, in the move's own words.
  'smjene.membership.moveConfirm',
  'smjene.membership.withdraw',
  'smjene.membership.withdrawPrompt',
  'smjene.membership.withdrawConfirm',
  'smjene.membership.cancel',
  'smjene.membership.saved',
  'smjene.membership.error.past',
  'smjene.membership.error.taken',
  'smjene.membership.error.order',
  'smjene.membership.error.unchanged',
  // TEAM POSITION: the same team and the same position.
  'smjene.membership.error.positionUnchanged',
  // TEAM POSITION: a team chosen with no position while positions are in use.
  'smjene.membership.error.positionRequired',
  'smjene.membership.error.scheduled',
  'smjene.membership.error.inEffect',
  'smjene.membership.error.archived',
  'smjene.membership.error.stale',
  // STORY 1.8: the roster screen and the Danas line. "No team" on Danas is
  // `smjene.membership.none` again, the words the member list uses.
  'smjene.roster.archived',
  'smjene.roster.back',
  // MEMBER RANK: a roster name with its rank beside it.
  'smjene.roster.withRank',
  // and the roster's own lowercase "unknown rank", beside lowercase labels.
  'smjene.roster.rankUnknown',
  // TEAM POSITION: a roster name with its position, and with both.
  'smjene.roster.withPosition',
  'smjene.roster.withRankAndPosition',
  // TEAM POSITION: the position control's label, the three fixed position
  // nouns, lowercase because they read beside a name, and a code this build
  // lacks.
  'smjene.position.label',
  'smjene.position.commander',
  'smjene.position.driver',
  'smjene.position.firefighter',
  'smjene.position.unknown',
  'smjene.roster.error.unavailable',
  'smjene.today.label',
  // STORY 2.1b: the hour band editor, under `organization.hourBands` because
  // the bands are an organization setting reached from `Organizacija`. Only a
  // name and a start are entered; the window, duration and midnight flag are
  // shown read-only, and zero bands state their uncovered hours in numbers
  // rather than saying the absence.
  // DESIGN REFRESH C: the organization screen's lede and the logo's accepted
  // formats under its label. The aside that explained the settings left with
  // story 7.18: the page states its facts itself.
  'organization.lede',
  // C500: what a screen reader hears while the settings are read.
  'organization.loading',
  'organization.logoHint',
  'organization.hourBands.heading',
  'organization.hourBands.name',
  'organization.hourBands.start',
  'organization.hourBands.duration.label',
  'organization.hourBands.duration.hours',
  'organization.hourBands.duration.hoursMinutes',
  'organization.hourBands.duration.minutes',
  'organization.hourBands.crossesMidnight',
  'organization.hourBands.uncovered',
  // DESIGN REFRESH C: the page's lede and explainer, the add dialog (its open
  // button, heading, close and cancel), the list and timeline headings, the
  // table's column heads, and the coverage sentence split into two stat tiles.
  // The window label is gone: both dialogs show the start and the computed end
  // side by side, with a hint that the end is never entered.
  'organization.hourBands.end',
  'organization.hourBands.endHint',
  'organization.hourBands.endPending',
  // The removal offer's visible word; its accessible name stays `remove`.
  'organization.hourBands.removeShort',
  'organization.hourBands.lede',
  'organization.hourBands.explainerTitle',
  'organization.hourBands.explainerBody',
  'organization.hourBands.open',
  'organization.hourBands.addHeading',
  'organization.hourBands.close',
  'organization.hourBands.cancel',
  'organization.hourBands.listHeading',
  'organization.hourBands.from',
  'organization.hourBands.to',
  'organization.hourBands.actions',
  'organization.hourBands.timelineHeading',
  'organization.hourBands.covered',
  'organization.hourBands.coveredValue',
  'organization.hourBands.add',
  'organization.hourBands.created',
  'organization.hourBands.edit',
  'organization.hourBands.editHeading',
  'organization.hourBands.save',
  'organization.hourBands.saved',
  'organization.hourBands.remove',
  'organization.hourBands.removePrompt',
  'organization.hourBands.removeConfirm',
  'organization.hourBands.removeCancel',
  'organization.hourBands.removed',
  'organization.hourBands.error.unavailable',
  'organization.hourBands.error.nameEmpty',
  'organization.hourBands.error.nameTooLong',
  'organization.hourBands.error.nameTaken',
  'organization.hourBands.error.startTaken',
  'organization.hourBands.error.startInvalid',
  'organization.hourBands.error.stale',
  'organization.hourBands.error.refused',
  'organization.hourBands.error.invalid',
  'organization.hourBands.error.saveUnavailable',
  'organization.hourBands.error.unknown',
  // STORY 2.2b: the shift type editor, under `rotation.shiftTypes` because
  // shift types live under Postavke rotacije. The one namespace that may say
  // the Shift Type — `Tip smjene`, never bare `smjena` — see
  // `teamTermOutOfTurn` below.
  'rotation.shiftTypes.heading',
  // DESIGN REFRESH C: the screen's lede, the add dialog (open, heading, close,
  // cancel), the table's column heads, and the archive offer's short word. The
  // link back left the edit screen, which is a dialog now.
  'rotation.shiftTypes.lede',
  'rotation.shiftTypes.open',
  'rotation.shiftTypes.addHeading',
  'rotation.shiftTypes.close',
  'rotation.shiftTypes.cancel',
  'rotation.shiftTypes.columnName',
  'rotation.shiftTypes.actions',
  'rotation.shiftTypes.archiveShort',
  'rotation.shiftTypes.archivedHeading',
  'rotation.shiftTypes.name',
  'rotation.shiftTypes.kind',
  'rotation.shiftTypes.working',
  'rotation.shiftTypes.nonworking',
  'rotation.shiftTypes.start',
  'rotation.shiftTypes.end',
  'rotation.shiftTypes.times',
  'rotation.shiftTypes.duration.label',
  'rotation.shiftTypes.duration.hours',
  'rotation.shiftTypes.duration.hoursMinutes',
  'rotation.shiftTypes.duration.minutes',
  'rotation.shiftTypes.crossesMidnight',
  'rotation.shiftTypes.noTimes',
  'rotation.shiftTypes.scheduled',
  'rotation.shiftTypes.add',
  'rotation.shiftTypes.created',
  'rotation.shiftTypes.edit',
  'rotation.shiftTypes.editHeading',
  'rotation.shiftTypes.viewHeading',
  'rotation.shiftTypes.save',
  'rotation.shiftTypes.renamed',
  'rotation.shiftTypes.timesHeading',
  'rotation.shiftTypes.timesFrom',
  'rotation.shiftTypes.timesNote',
  'rotation.shiftTypes.timesCorrect',
  'rotation.shiftTypes.timesSet',
  'rotation.shiftTypes.timesSaved',
  'rotation.shiftTypes.cancelScheduled',
  'rotation.shiftTypes.timesCancelled',
  'rotation.shiftTypes.archive',
  'rotation.shiftTypes.archivePrompt',
  'rotation.shiftTypes.archiveConfirm',
  'rotation.shiftTypes.archiveCancel',
  'rotation.shiftTypes.archivedDone',
  'rotation.shiftTypes.archivedNote',
  'rotation.shiftTypes.error.unavailable',
  'rotation.shiftTypes.error.nameEmpty',
  'rotation.shiftTypes.error.nameTooLong',
  // 0076 (epic 17 retro A4): the same refusal for a shift type's name.
  'rotation.shiftTypes.error.nameControl',
  'rotation.shiftTypes.error.nameTaken',
  'rotation.shiftTypes.error.timeInvalid',
  'rotation.shiftTypes.error.dateInvalid',
  'rotation.shiftTypes.error.timesRefused',
  'rotation.shiftTypes.error.timesUnchanged',
  'rotation.shiftTypes.error.changeScheduled',
  // 0036: an archive of a type a rotation in force or scheduled steps through.
  'rotation.shiftTypes.error.inRotation',
  'rotation.shiftTypes.error.createdWithoutTimes',
  'rotation.shiftTypes.error.stale',
  'rotation.shiftTypes.error.refused',
  'rotation.shiftTypes.error.invalid',
  'rotation.shiftTypes.error.saveUnavailable',
  'rotation.shiftTypes.error.unknown',
  // STORY 2.3b: the rotation builder, under `rotation.builder` — the pattern
  // and its live figures, the shared anchor and each team's step, the cycle
  // preview, the save, and its refusals. There `smjen` names the TEAM, as in
  // `smjene.*`, and the Shift Type may not be said at all (`teamTermOutOfTurn`
  // below): a step's type is shown by its own name, which is data.
  'rotation.builder.patternHeading',
  'rotation.builder.patternLede',
  'rotation.builder.patternEmpty',
  'rotation.builder.stepsCaption',
  'rotation.builder.stepPosition',
  'rotation.builder.archivedStep',
  // AS RENEGOTIATED: the drag handle's name and role description, the
  // keyboard instructions and the four announcements — every word dnd-kit
  // would otherwise say in English.
  'rotation.builder.drag.handle',
  'rotation.builder.drag.roleDescription',
  'rotation.builder.drag.instructions',
  'rotation.builder.drag.lifted',
  'rotation.builder.drag.over',
  'rotation.builder.drag.dropped',
  'rotation.builder.drag.cancelled',
  'rotation.builder.remove',
  'rotation.builder.newStep',
  'rotation.builder.addStep',
  'rotation.builder.cycleLengthLabel',
  'rotation.builder.workingStepsLabel',
  'rotation.builder.nonWorkingStepsLabel',
  'rotation.builder.cycleHoursLabel',
  'rotation.builder.cycleHoursUnknown',
  'rotation.builder.offsetsHeading',
  'rotation.builder.anchor',
  'rotation.builder.anchorNote',
  'rotation.builder.howTitle',
  'rotation.builder.howBody',
  'rotation.builder.columnTeam',
  'rotation.builder.columnOffset',
  'rotation.builder.columnOnAnchor',
  // OWNER ADDITION: spread every team's step evenly over the cycle.
  'rotation.builder.spread',
  'rotation.builder.offsetOf',
  'rotation.builder.stepOption',
  'rotation.builder.offsetsEmpty',
  'rotation.builder.previewHeading',
  'rotation.builder.previewLede',
  'rotation.builder.dayNumber',
  'rotation.builder.cycleLabel',
  'rotation.builder.previewCycles',
  'rotation.builder.save',
  'rotation.builder.saveNote',
  // STORY 11.2: the builder's *Što se mijenja*, over the short-staffed block.
  'rotation.builder.changes',
  // STORY 5.5c: the save bar's region label, its "Odbaci promjene", and its
  // hint with and without the rotation in force.
  'rotation.builder.saveBar.label',
  'rotation.builder.saveBar.discard',
  'rotation.builder.saveBar.hint',
  'rotation.builder.saveBar.hintInForce',
  'rotation.builder.saved',
  // STORY 2.5: the save's warnings, in the success notice. One date and its
  // types; the rest gap true on the clock (`24 h rada bez slobodnog dana
  // između`), with an unknown duration and an endless pattern each said as
  // such; and the two separators, a list's and a run's. Still the builder's
  // namespace: `smjen` names the team, and a type is shown by its own name.
  'rotation.builder.warnings.date',
  'rotation.builder.warnings.restGap',
  'rotation.builder.warnings.restGapUnknown',
  'rotation.builder.warnings.restGapEndless',
  'rotation.builder.warnings.restGapEndlessUnknown',
  'rotation.builder.warnings.listSeparator',
  'rotation.builder.warnings.typeSeparator',
  // STORY 2.6: a change from a date forward. `Vrijedi od` beside the anchor;
  // the cancel of a scheduled change — its offer beside the refusal, its
  // prompt, keep and confirm, the confirmation and the stale refusal; and
  // `Povijest rotacije` — its heading, lede, empty note, five column heads,
  // the save time, the unknown author and the three statuses, in words.
  'rotation.builder.effectiveFrom',
  'rotation.builder.cancelScheduled.offer',
  'rotation.builder.cancelScheduled.prompt',
  'rotation.builder.cancelScheduled.confirm',
  'rotation.builder.cancelScheduled.keep',
  'rotation.builder.cancelScheduled.done',
  'rotation.builder.cancelScheduled.stale',
  'rotation.builder.history.heading',
  'rotation.builder.history.lede',
  'rotation.builder.history.empty',
  'rotation.builder.history.columnEffective',
  'rotation.builder.history.columnStatus',
  'rotation.builder.history.columnAuthor',
  'rotation.builder.history.columnSaved',
  'rotation.builder.history.columnTeams',
  'rotation.builder.history.savedAt',
  'rotation.builder.history.unknownAuthor',
  'rotation.builder.history.status.scheduled',
  'rotation.builder.history.status.inForce',
  'rotation.builder.history.status.previous',
  // STORY 2.4: the phone stepper, under `rotation.builder.stepper` — the bar's
  // label, the progress line, the four step names, a reached step's
  // "završeno", Natrag, and Dalje naming the step it leads to. Still the
  // builder's namespace, so the team-term rule holds: `Tipovi` alone, never
  // the Shift Type.
  'rotation.builder.stepper.label',
  'rotation.builder.stepper.progress',
  'rotation.builder.stepper.step.types',
  'rotation.builder.stepper.step.pattern',
  'rotation.builder.stepper.step.offsets',
  'rotation.builder.stepper.step.preview',
  'rotation.builder.stepper.done',
  'rotation.builder.stepper.back',
  'rotation.builder.stepper.next.pattern',
  'rotation.builder.stepper.next.offsets',
  'rotation.builder.stepper.next.preview',
  'rotation.builder.error.unavailable',
  'rotation.builder.error.empty',
  'rotation.builder.error.noTeams',
  'rotation.builder.error.scheduled',
  // STORY 2.6: an effective date before today.
  'rotation.builder.error.effectivePast',
  'rotation.builder.error.effectiveTooFar',
  'rotation.builder.error.typeArchived',
  'rotation.builder.error.unchanged',
  'rotation.builder.error.changedToday',
  'rotation.builder.error.refused',
  'rotation.builder.error.saveUnavailable',
  'rotation.builder.error.nothingChanged',
  // STORY 3.1: the calendar — the month heading, the previous and next
  // months, `Ovaj mjesec`, the date column head, the no-rotation label for
  // screen readers, the no-teams note and the one read failure. Its columns
  // are teams, so `smjena` here is the Team.
  'kalendar.monthHeading',
  'kalendar.previous',
  'kalendar.next',
  'kalendar.current',
  // STORY 7.4: the month toolbar — the group's name, the trigger's name, the
  // picker's name, "ovaj mjesec" in the trigger and "ovaj" under the current
  // month in the picker, and the picker's year ‹ and ›.
  'kalendar.month',
  'kalendar.chooseMonth',
  'kalendar.monthPicker',
  'kalendar.thisMonthLabel',
  'kalendar.thisMonthShort',
  'kalendar.previousYear',
  'kalendar.nextYear',
  // DEFERRED-WORK E792, E795: the picker's phone sheet close, and its footer's key hint.
  'kalendar.monthPickerClose',
  'kalendar.monthPickerKeys',
  'kalendar.noRotation',
  'kalendar.noTeams',
  // STORY 19.4 (UX-DR70): where a schedule comes from.
  'kalendar.noTeamsWhy',
  // STORY 21.25 (UX-DR83), *Kalendar kao papir*: the paper grid — its corner
  // (the date column head is gone: the dates are the columns), the teams'
  // heading, a person's no role and no team, a filter that leaves nothing,
  // a person's days that cannot be read, the
  // key of letters with its entry, *Slobodno* and its mark, a staffing
  // group's `+N` (story 21.6's groups), and a person's cell's words (off,
  // none, inactive).
  'kalendar.paper.corner',
  'kalendar.paper.teams',
  'kalendar.paper.noRole',
  'kalendar.paper.noTeam',
  'kalendar.paper.empty',
  'kalendar.paper.unavailable',
  'kalendar.paper.letters',
  'kalendar.paper.letter',
  'kalendar.paper.off',
  'kalendar.paper.offMark',
  'kalendar.paper.groupMark',
  'kalendar.paper.cell.off',
  'kalendar.paper.cell.none',
  'kalendar.paper.cell.inactive',
  // Story 21.18 (UX-DR78): a holiday shown — the word *blagdan* (an emptied
  // cell, and after a date in a label), `blagdan {name}` for a screen reader,
  // a key line `{dayMonth} {name}`, and the day detail's two sentences on an
  // emptied day.
  'kalendar.holiday.word',
  'kalendar.holiday.label',
  'kalendar.holiday.keyLine',
  'kalendar.holiday.dayOff',
  'kalendar.holiday.dayOffGroups',
  'kalendar.holiday.projected',
  'kalendar.error.unavailable',
  // STORY 3.2a: the mode switch — its label, *Moj raspored* and *Sve smjene*
  // — the notice for a viewer on no team all month, and a day on no team.
  // `smjen` is the Team here too: `Sve smjene` is every team.
  'kalendar.mode.label',
  'kalendar.mode.moj',
  'kalendar.mode.sve',
  'kalendar.noTeam',
  // DEFERRED-WORK E822: *Moj raspored*'s sentence, with the team and without.
  'kalendar.ownNote',
  'kalendar.ownNoteNoTeam',
  'kalendar.day.noTeam',
  // STORY 3.2b: the modifier vocabulary — the legend's heading and the four
  // marks' labels, read in the legend and in every cell's label.
  'kalendar.legend',
  'kalendar.modifier.conflict',
  'kalendar.modifier.overridden',
  'kalendar.modifier.leave',
  'kalendar.modifier.uncovered',
  // STORY 11.3: the fifth mark, short-staffed.
  'kalendar.modifier.shortStaffed',
  // STORY 21.6 (UX-DR73): a Personal Shift's assigned mark — a cell field, not a
  // modifier — and the legend's pencil; `bez tima` for one counted with no team.
  'kalendar.cell.assigned',
  'kalendar.cell.assignedShort',
  // STORY 21.10: a day detail member on the team through their own rotation.
  'kalendar.cell.personalRotation',
  'kalendar.cell.noTeam',
  'kalendar.cell.noTeamShown',
  'kalendar.legendAssigned',
  // STORY 5.3c: the unavailable alert's retry, which reads the schedule and
  // the leave the marks stand on again.
  'kalendar.retry',
  // STORY 3.3b: the note for a person on no team all month. The filter
  // itself moved to the shared `filter.*` namespace in story 7.5.
  'kalendar.person.noTeam',
  // B449: an inactive day, month or person, never read as no team.
  'kalendar.inactive',
  'kalendar.day.inactive',
  'kalendar.person.inactive',
  // STORY 7.5: the filter bar Kalendar and Sati share, which replaced the
  // calendar's one Select (3.3a/3.3b) and Sati's two (4.2): the bar's name,
  // `Filtri` with and without its count, a chip in each of its four states,
  // a ✕'s two names, the pickers' names and options, the search, its match
  // count, `Bez smjene`, the summary for one person (with and without a
  // team), `Poništi filtre`, the phone sheet's title, close, headings, note,
  // `Poništi`, and the empty table's sentences (the generic one for a filter
  // alone included), its way out and the twelve months in the locative. `Smjena` is the Team throughout.
  // STORY 15.7: `Filtri · N` gave way to the count Badge's name, `Filtri,
  // aktivno: N`; the active chips' `Očisti sve`, and the sheet pickers'
  // search label and their `Nema rezultata` arrived.
  'filter.label',
  'filter.open',
  'filter.openActive',
  'filter.clearAll',
  'filter.optionSearch',
  'filter.noMatch',
  'filter.teamReplaced',
  'filter.chip.team',
  'filter.chip.teamAll',
  'filter.chip.person',
  'filter.remove.team',
  'filter.remove.person',
  'filter.teamPicker',
  'filter.personPicker',
  'filter.allTeams',
  'filter.allPeople',
  'filter.teamGroup',
  'filter.noTeam',
  'filter.search',
  'filter.matches',
  'filter.summary.person',
  'filter.summary.personNoTeam',
  'filter.clear',
  'filter.sheetTitle',
  'filter.sheetClose',
  'filter.team',
  'filter.person',
  'filter.replaceNote',
  'filter.sheetReset',
  // STORY 21.25: *Posao* in *Kalendar*'s and *Ručni raspored*'s *Filtri* —
  // its chip and ✕, its field and picker, *Svi poslovi*, *Bez posla*, and the
  // summary with the role after it.
  'filter.chip.role',
  'filter.remove.role',
  'filter.role',
  'filter.rolePicker',
  'filter.allRoles',
  'filter.noRole',
  'filter.summary.withRole',
  // STORY 21.23: the compact toolbar — the panel's `Primijeni`, the chips'
  // own group, the search's placeholder, and `Prikaz` and `Izvoz` with their
  // menus' names.
  'filter.sheetApply',
  'filter.activeLabel',
  'toolbar.searchPlaceholder',
  'toolbar.view',
  'toolbar.viewMenu',
  'toolbar.export',
  'toolbar.exportMenu',
  'filter.empty.filtered',
  'filter.empty.notInTeam',
  'filter.empty.inTeam',
  'filter.empty.noTeam',
  'filter.empty.removeTeam',
  'filter.monthIn.1',
  'filter.monthIn.2',
  'filter.monthIn.3',
  'filter.monthIn.4',
  'filter.monthIn.5',
  'filter.monthIn.6',
  'filter.monthIn.7',
  'filter.monthIn.8',
  'filter.monthIn.9',
  'filter.monthIn.10',
  'filter.monthIn.11',
  'filter.monthIn.12',
  // STORY 7.6: the phone's sort control Sati and Ljudi share — its visible
  // `Poredano: {column}`, its accessible name with the direction, the two
  // directions, the sorted option, and the name of the list it opens. `{column}` is
  // a heading's own key or a band's name as stored. `sort.option` names the
  // sorted column in the list with its direction, its arrow being hidden.
  'sort.label',
  'sort.name',
  'sort.option',
  'sort.ascending',
  'sort.descending',
  'sort.picker',
  // STORY 3.4b: the day detail — its title (the team and the date), its close, the heading over the roster, a
  // working day with nobody on it, an off day and a day with no rotation.
  // `{team}` is the Team.
  'kalendar.detail.title',
  'kalendar.detail.close',
  'kalendar.detail.roster',
  'kalendar.detail.empty',
  'kalendar.detail.off',
  'kalendar.detail.noRotation',
  // STORY 21.6: a staffing group's own section, `Dan · ručno`.
  'kalendar.detail.group',
  // STORY 21.6 (review): an off or no-rotation day that has a group, never "ne radi".
  'kalendar.detail.offGroups',
  'kalendar.detail.noRotationGroups',
  // STORY 7.9: day detail is facts, and each change its own dialog — the
  // *Izmjene* heading and the sentence for a day with none; the day's
  // unresolved conflict (heading, line, "Riješi konflikt"); a type with its
  // times, and a change dialog's description (the day with that type); both
  // dialogs' cancel; and *Što se mijenja* — its label, the type from and to,
  // who leaves and who arrives, an hour delta signed less or more, and
  // nobody's hours moving. The hours line is a plural, above.
  'kalendar.detail.changes.heading',
  'kalendar.detail.changes.empty',
  'kalendar.detail.conflict.line',
  // A conflict line said without dates (a leave the derivation cannot find),
  // a member the snapshot does not hold, the preview's side with no rotation,
  // the type dialog's placeholder and its refusal, each dialog's close named
  // after its change, and the notice when the day stops offering either form.
  'kalendar.detail.conflict.lineUndated',
  'kalendar.detail.unknownMember',
  'kalendar.detail.preview.noType',
  'kalendar.detail.override.set.choose',
  'kalendar.detail.override.refused.type',
  'kalendar.detail.override.set.close',
  'kalendar.detail.rosterChange.set.close',
  'kalendar.detail.rosterChange.refused.notOffered',
  'kalendar.detail.override.refused.notOffered',
  'kalendar.detail.conflict.resolve',
  'kalendar.detail.typeTimes',
  'kalendar.detail.changeContext',
  'kalendar.detail.override.set.cancel',
  'kalendar.detail.rosterChange.set.cancel',
  'kalendar.detail.preview.heading',
  'kalendar.detail.preview.type',
  'kalendar.detail.preview.out',
  'kalendar.detail.preview.in',
  'kalendar.detail.preview.less',
  'kalendar.detail.preview.more',
  'kalendar.detail.preview.noHours',
  // STORY 3.5a: the day detail's override block — its heading, the type the
  // rotation projects, the author (or an unknown one), when it was saved and
  // its reason. `Izmjena` names the change, never a shift type.
  'kalendar.detail.override.heading',
  'kalendar.detail.override.projected',
  'kalendar.detail.override.author',
  'kalendar.detail.override.unknownAuthor',
  'kalendar.detail.override.savedAt',
  'kalendar.detail.override.reason',
  // STORY 3.5b: the admin's override form in the day detail — its heading,
  // the type and reason fields, save and saving; the removal's action, its
  // neutral confirmation (naming the team, the date and the projected type
  // restored), confirm, cancel and removing; and the six refusals.
  'kalendar.detail.override.set.heading',
  'kalendar.detail.override.set.type',
  'kalendar.detail.override.set.reason',
  'kalendar.detail.override.set.save',
  'kalendar.detail.override.set.saving',
  'kalendar.detail.override.remove.action',
  'kalendar.detail.override.remove.prompt',
  'kalendar.detail.override.remove.confirm',
  'kalendar.detail.override.remove.cancel',
  'kalendar.detail.override.remove.removing',
  'kalendar.detail.override.refused.reason',
  'kalendar.detail.override.refused.sameAsProjected',
  'kalendar.detail.override.refused.taken',
  'kalendar.detail.override.refused.gone',
  // 0036: a team or type archived while the day was open, named.
  'kalendar.detail.override.refused.archived',
  'kalendar.detail.override.refused.denied',
  'kalendar.detail.override.refused.failed',
  // STORY 3.5b, after review: what a landed write says, in a `role="status"`
  // Notice — the save, and the removal with the type the rotation restores.
  'kalendar.detail.override.saved',
  'kalendar.detail.override.removed',
  // STORY 3.5c: an override a rotation change left pending, in the day detail
  // — the block's heading, body and the type it names, and the removal's
  // prompt and confirmation where no rotation governs the day; and in the
  // rotation builder, `Izmjene za pregled` — its heading and lede, a row's
  // title, type, projected type or no rotation, reason, author and unknown
  // author, the three actions, the amend's dialog, the discard's neutral
  // confirmation, what a landed disposition says and the five refusals.
  'kalendar.detail.override.pending.heading',
  'kalendar.detail.override.pending.body',
  'kalendar.detail.override.pending.type',
  'kalendar.detail.override.pending.removePrompt',
  'kalendar.detail.override.pending.removed',
  'rotation.builder.overrides.heading',
  'rotation.builder.overrides.lede',
  'rotation.builder.overrides.title',
  'rotation.builder.overrides.type',
  'rotation.builder.overrides.projected',
  'rotation.builder.overrides.noRotation',
  'rotation.builder.overrides.reason',
  'rotation.builder.overrides.author',
  'rotation.builder.overrides.unknownAuthor',
  'rotation.builder.overrides.unavailable',
  'rotation.builder.overrides.confirm',
  'rotation.builder.overrides.amend',
  'rotation.builder.overrides.discard',
  'rotation.builder.overrides.amendDialog.title',
  'rotation.builder.overrides.amendDialog.type',
  'rotation.builder.overrides.amendDialog.reason',
  'rotation.builder.overrides.amendDialog.save',
  'rotation.builder.overrides.amendDialog.saving',
  'rotation.builder.overrides.amendDialog.cancel',
  'rotation.builder.overrides.amendDialog.close',
  'rotation.builder.overrides.discardDialog.prompt',
  'rotation.builder.overrides.discardDialog.promptNoRotation',
  'rotation.builder.overrides.discardDialog.confirm',
  'rotation.builder.overrides.discardDialog.cancel',
  'rotation.builder.overrides.discardDialog.discarding',
  'rotation.builder.overrides.done.confirmed',
  'rotation.builder.overrides.done.amended',
  'rotation.builder.overrides.done.discarded',
  'rotation.builder.overrides.refused.denied',
  'rotation.builder.overrides.refused.gone',
  'rotation.builder.overrides.refused.archived',
  // 0035: a confirmation refused because the rotation version governing the
  // override's date changed since the review was read.
  'rotation.builder.overrides.refused.changed',
  'rotation.builder.overrides.refused.reason',
  'rotation.builder.overrides.refused.sameAsProjected',
  'rotation.builder.overrides.refused.failed',
  // 0039: the roster layer of the same review — a row's change said as a
  // replacement, an arrival or a removal, its amend's title and member
  // field, its discard's prompt, and its two refusals (the same arriving
  // member, and one another live change already puts on).
  'rotation.builder.overrides.roster.replaced',
  'rotation.builder.overrides.roster.added',
  'rotation.builder.overrides.roster.removed',
  'rotation.builder.overrides.amendDialog.titleRoster',
  'rotation.builder.overrides.amendDialog.member',
  'rotation.builder.overrides.discardDialog.promptRoster',
  'rotation.builder.overrides.refused.sameMember',
  'rotation.builder.overrides.refused.taken',
  // STORY 5.5a: the rotation save's erasure confirmation — a row's title and
  // its two second lines (the team free that day, or working without the
  // member), the toggles' group label, "Potvrdi brisanje" and "Zadrži", the
  // way back and the kept hint — and the refusal when what the save would
  // erase cannot be checked, with its retry. The title and the lede are
  // plurals, above.
  'rotation.builder.erasures.rowTitle',
  'rotation.builder.erasures.rowFree',
  'rotation.builder.erasures.rowWithout',
  'rotation.builder.erasures.decision',
  'rotation.builder.erasures.confirm',
  'rotation.builder.erasures.keep',
  'rotation.builder.erasures.back',
  'rotation.builder.erasures.kept',
  // The polite line when the list changed since it was decided (review).
  'rotation.builder.erasures.changed',
  'rotation.builder.erasures.unavailable',
  'rotation.builder.erasures.retry',
  // STORY 5.5g: the cancel's own erasure dialog — the same parts in its own
  // words ("nakon poništavanja: …", "odustani od poništavanja", "Natrag") —
  // and its refusal and retry, inside the cancel's confirmation. The title,
  // the lede and the removed count are plurals, above. ITS OWN BLOCK, not the
  // save's `rotation.builder.erasures.*`: a cancel is no new rotation and
  // leaves no draft to edit, so the save's row line, kept hint and way back
  // would say what is not true here.
  'rotation.builder.cancelScheduled.erasures.rowTitle',
  'rotation.builder.cancelScheduled.erasures.rowFree',
  'rotation.builder.cancelScheduled.erasures.rowWithout',
  'rotation.builder.cancelScheduled.erasures.decision',
  'rotation.builder.cancelScheduled.erasures.confirm',
  'rotation.builder.cancelScheduled.erasures.keep',
  'rotation.builder.cancelScheduled.erasures.back',
  'rotation.builder.cancelScheduled.erasures.kept',
  'rotation.builder.cancelScheduled.erasures.changed',
  'rotation.builder.cancelScheduled.erasures.unavailable',
  'rotation.builder.cancelScheduled.erasures.retry',
  // STORY 3.6a: the day detail's roster changes — the block's heading, an
  // addition, a removal and a replacement (`{out} → {in}`), and the heading
  // of those a rotation change left pending. The author, time, reason and an
  // unknown member reuse 3.5a's `kalendar.detail.override.*`.
  'kalendar.detail.rosterChange.heading',
  'kalendar.detail.rosterChange.added',
  'kalendar.detail.rosterChange.removed',
  'kalendar.detail.rosterChange.replaced',
  'kalendar.detail.rosterChange.pendingHeading',
  // STORY 3.6b: the admin's roster form — its heading, "Skida se" and
  // "Dolazi", the "— nitko —" option, the reason, save and saving, and a
  // member on no team — the removal's action, prompt, confirm, cancel and
  // removing, the two landed notices, the heading of the inert changes, and
  // the six refusals.
  'kalendar.detail.rosterChange.inertHeading',
  'kalendar.detail.rosterChange.set.heading',
  'kalendar.detail.rosterChange.set.out',
  'kalendar.detail.rosterChange.set.in',
  'kalendar.detail.rosterChange.set.none',
  'kalendar.detail.rosterChange.set.reason',
  'kalendar.detail.rosterChange.set.save',
  'kalendar.detail.rosterChange.set.saving',
  'kalendar.detail.rosterChange.set.noTeam',
  'kalendar.detail.rosterChange.remove.action',
  'kalendar.detail.rosterChange.remove.prompt',
  'kalendar.detail.rosterChange.remove.confirm',
  'kalendar.detail.rosterChange.remove.cancel',
  'kalendar.detail.rosterChange.remove.removing',
  'kalendar.detail.rosterChange.saved',
  'kalendar.detail.rosterChange.removedDone',
  'kalendar.detail.rosterChange.refused.member',
  'kalendar.detail.rosterChange.refused.reason',
  'kalendar.detail.rosterChange.refused.taken',
  'kalendar.detail.rosterChange.refused.gone',
  // 0036: a team archived while the day was open, named.
  'kalendar.detail.rosterChange.refused.archived',
  'kalendar.detail.rosterChange.refused.denied',
  'kalendar.detail.rosterChange.refused.failed',
  // EPIC 4 RETRO C2: the roster form's neutral hint for a member who already
  // works an overlapping shift.
  'kalendar.detail.rosterChange.set.overlap',
  // STORY 5.5b: a roster change's erasure confirmation — a row's title and
  // its second line ("nakon promjene: {team} taj dan bez {member}"; no "taj
  // dan slobodna" as the rotation has: a roster change never changes whether
  // the team works that day), the toggles' group label, "Potvrdi brisanje"
  // and "Zadrži", the way back, the kept hint (a save's, and a removal's own)
  // and the changed line — and the refusal when what the change would erase
  // cannot be checked, with its retry. The title, the ledes and the removed
  // count are plurals, above.
  'kalendar.detail.rosterChange.erasures.rowTitle',
  'kalendar.detail.rosterChange.erasures.rowWithout',
  'kalendar.detail.rosterChange.erasures.decision',
  'kalendar.detail.rosterChange.erasures.confirm',
  'kalendar.detail.rosterChange.erasures.keep',
  'kalendar.detail.rosterChange.erasures.back',
  'kalendar.detail.rosterChange.erasures.kept',
  'kalendar.detail.rosterChange.erasures.keptRemoval',
  'kalendar.detail.rosterChange.erasures.changed',
  'kalendar.detail.rosterChange.erasures.unavailable',
  'kalendar.detail.rosterChange.erasures.retry',
  // STORY 5.5f: a shift-type override's erasure confirmation — a row's title
  // and its second line ("nakon promjene: {team} taj dan slobodna"; never
  // "taj dan bez": an override never changes who is rostered), the toggles'
  // group label, "Potvrdi brisanje" and "Zadrži", the way back, the kept
  // hint (a set's, and a removal's own) and the changed line — and the
  // refusal when what the write would erase cannot be checked, with its
  // retry. The title, the ledes and the removed count are plurals, above.
  'kalendar.detail.override.erasures.rowTitle',
  'kalendar.detail.override.erasures.rowFree',
  'kalendar.detail.override.erasures.decision',
  'kalendar.detail.override.erasures.confirm',
  'kalendar.detail.override.erasures.keep',
  'kalendar.detail.override.erasures.back',
  'kalendar.detail.override.erasures.kept',
  'kalendar.detail.override.erasures.keptRemoval',
  'kalendar.detail.override.erasures.changed',
  'kalendar.detail.override.erasures.unavailable',
  'kalendar.detail.override.erasures.retry',
  // STORY 5.5h: the builder's override review's erasure dialog — a row's
  // title and its second line ("nakon promjene: {team} taj dan slobodna"; a
  // shift-type override never changes who is rostered), the toggles' group
  // label, "Potvrdi brisanje" and "Zadrži", the way back, the kept hint and
  // the changed line — and the refusal when what a confirm or an amend would
  // erase cannot be checked, with its retry. The title, the lede and the
  // removed count are plurals, above.
  'rotation.builder.overrides.erasures.rowTitle',
  'rotation.builder.overrides.erasures.rowFree',
  // 0039: a roster override's erasure row, "taj dan bez {member}".
  'rotation.builder.overrides.erasures.rowWithout',
  'rotation.builder.overrides.erasures.decision',
  'rotation.builder.overrides.erasures.confirm',
  'rotation.builder.overrides.erasures.keep',
  'rotation.builder.overrides.erasures.back',
  'rotation.builder.overrides.erasures.kept',
  'rotation.builder.overrides.erasures.changed',
  'rotation.builder.overrides.erasures.unavailable',
  'rotation.builder.overrides.erasures.retry',
  // The dialog's own save after a confirm, "Potvrdi izmjenu", apart from "Potvrdi brisanje".
  'rotation.builder.overrides.erasures.saveConfirm',
  // STORY 5.5e: the member page's erasure dialogs, shared by the team and
  // status cards — a row's title and its second line ("nakon promjene:
  // {team} taj dan bez {member}", the team the conflict was on), the
  // toggles' group label, "Potvrdi brisanje" and "Zadrži", the way back, the
  // kept hint and the changed line — and the refusal when what the change
  // would erase cannot be checked, with its retry. The title, the lede and
  // the removed count are plurals, above.
  'ljudi.erasures.rowTitle',
  'ljudi.erasures.rowWithout',
  'ljudi.erasures.decision',
  'ljudi.erasures.confirm',
  'ljudi.erasures.keep',
  'ljudi.erasures.back',
  'ljudi.erasures.kept',
  'ljudi.erasures.changed',
  'ljudi.erasures.unavailable',
  'ljudi.erasures.retry',
  // STORY 4.1b: *Sati* — the total's and the shift count's labels, the bands'
  // heading and the one failure. The hours themselves are the band screens'
  // `organization.hourBands.duration.*` units. STORY 13.2 (DI-8): the leave
  // row's fixed *Godišnji odmor* gave way to one row per drawing absence type,
  // named by its stored name, and *Ostala odsutnost* for every type that does
  // not draw, which names no type.
  'sati.total',
  // Story 21.19 (R13.7): *Sati na blagdan*, the worked hours inside a holiday.
  'sati.holiday',
  'sati.shifts',
  'sati.bands',
  'sati.otherAbsence',
  // The mark of an empty figure: a member's leave of 0 reads as an absence,
  // never as `0 h` (Epic 4 retro, R2).
  'sati.noFigure',
  // C587: the word a screen reader hears in its place, the glyph hidden.
  'sati.noFigureWord',
  'sati.error.unavailable',
  // STORY 4.2: an admin's organization table on *Sati* — its caption, its
  // column headings, the mark of a member on no team, and the line a month
  // with nobody shows. Band headings are the bands' names as stored, never
  // keys. Its filters and its filtered-empty sentences moved to the shared
  // `filter.*` namespace in story 7.5.
  'sati.organization.caption',
  'sati.organization.member',
  'sati.organization.team',
  'sati.organization.shifts',
  'sati.organization.total',
  'sati.organization.noTeam',
  'sati.organization.noTeamWord',
  'sati.organization.emptyMonth',
  // STORY 4.3: the organization table's one export — its action, the label
  // it wears while the file is built, the line a failed build shows, and the
  // sheet's and the file's names. The column headings are 4.2's keys above;
  // the file's band headings are the bands' names as stored.
  'sati.organization.export.action',
  'sati.organization.export.pending',
  'sati.organization.export.failed',
  'sati.organization.export.sheetName',
  // LEAVE IN DAYS (2026-10-10): the file's leave headings name their unit,
  // days, since a number format cannot inflect `dan/dana`. STORY 13.2: one
  // per leave column, `{name} (dani)`, the name organization data or
  // *Ostala odsutnost* — never a type named in the resource (DI-8).
  'sati.organization.export.days',
  'sati.organization.export.fileName',
  // STORY 5.3d: the organization table's and the file's column of shifts in
  // unresolved conflict, and the retry the unavailable message offers when a
  // read failed — the snapshot's or the leave's *Sati* now waits for.
  'sati.organization.conflicts',
  'sati.retry',
  // STORY 7.14: a member's page title, *Moji sati*; the organization table's
  // footer total; and the dialog behind an hours figure's ⓘ — the button's
  // name, the dialog's title, close, month and member lines, a shift's line
  // and its words for a shift in unresolved conflict, the sum's name, the
  // empty and the unavailable sentences, and the three words a shift's source
  // reads as. The figures and names are data.
  'sati.title.own',
  'sati.organization.footer',
  'sati.explain.open',
  'sati.explain.title',
  'sati.explain.contextUnavailable',
  'sati.explain.close',
  'sati.explain.month',
  'sati.explain.memberMonth',
  'sati.explain.line',
  // LEAVE IN DAYS (2026-10-10): a leave line names a charged date's team and shift type, with no source.
  'sati.explain.leaveLine',
  'sati.explain.conflict',
  'sati.explain.plus',
  'sati.explain.equals',
  'sati.explain.sum',
  'sati.explain.empty',
  'sati.explain.unavailable',
  'sati.explain.source.rotation',
  'sati.explain.source.change',
  'sati.explain.source.replacement',
  // STORY 5.1c: the member page's leave card — its heading, the used and
  // balance figures' labels (the allowance's is `ljudi.leave`), the form's
  // legend, its two date labels and its action, the preview's two labels, the
  // three reasons no preview is shown, the overlap line (a preview note, and
  // the refusal when the conflict could not be read), the refusal naming the
  // conflicting record's dates, the denied and failed refusals, the line a
  // failed read shows in place of the figures with its retry, the line for a
  // member with no schedule to cost against, the reason a range the domain
  // will not cost is not sent, and the saved line when the re-read after a
  // save did not answer.
  'ljudi.leaveRecord.heading',
  'ljudi.leaveRecord.used',
  'ljudi.leaveRecord.balance',
  'ljudi.leaveRecord.from',
  'ljudi.leaveRecord.to',
  'ljudi.leaveRecord.cost',
  'ljudi.leaveRecord.balanceAfter',
  'ljudi.leaveRecord.incomplete',
  'ljudi.leaveRecord.reversed',
  'ljudi.leaveRecord.tooLong',
  'ljudi.leaveRecord.refused',
  'ljudi.leaveRecord.savedPlain',
  'ljudi.leaveRecord.unscheduled',
  'ljudi.leaveRecord.retry',
  'ljudi.leaveRecord.overlap',
  'ljudi.leaveRecord.overlapConflict',
  'ljudi.leaveRecord.save',
  'ljudi.leaveRecord.denied',
  'ljudi.leaveRecord.failed',
  'ljudi.leaveRecord.unavailable',
  // STORY 5.2b: the card's list of live records — its heading and the line
  // for none — each row's two actions, short and named in full; the form's
  // amend mode — its legend naming the record, its save and cancel, and the
  // reason an unchanged range is not sent — the plain amended line and the
  // amend's denied and failed refusals; the removal's confirmation — its
  // prompt naming the range and its cost, confirm, cancel and the label it
  // wears in flight — the removed line, the removal's denied and failed
  // refusals, and the line for a record already gone.
  'ljudi.leaveRecord.recordsHeading',
  'ljudi.leaveRecord.recordsEmpty',
  'ljudi.leaveRecord.amend',
  'ljudi.leaveRecord.amendName',
  'ljudi.leaveRecord.amendSave',
  'ljudi.leaveRecord.amendCancel',
  'ljudi.leaveRecord.unchanged',
  'ljudi.leaveRecord.type',
  'ljudi.leaveRecord.typeUnchosen',
  // STORY 13.5: the half day — the *Pola dana* switch and its hint, the half
  // group's label, its two cards and their times, the two reasons a half day
  // is not sent, and a half day's cost in a list, each half.
  'ljudi.leaveRecord.halfDay',
  'ljudi.leaveRecord.halfDayHint',
  'ljudi.leaveRecord.half',
  'ljudi.leaveRecord.halfFirst',
  'ljudi.leaveRecord.halfSecond',
  'ljudi.leaveRecord.halfTimes',
  'ljudi.leaveRecord.halfUnchosen',
  'ljudi.leaveRecord.halfRefused',
  'ljudi.leaveRecord.costHalfFirst',
  'ljudi.leaveRecord.costHalfSecond',
  // STORY 13.5b: a half-day request's range, each half, on the review,
  // *Za odluku* and the member's own list.
  'ljudi.leaveRecord.rangeHalfFirst',
  'ljudi.leaveRecord.rangeHalfSecond',
  'ljudi.leaveRecord.balanceUnchanged',
  'ljudi.leaveRecord.amendedPlain',
  'ljudi.leaveRecord.amendDenied',
  'ljudi.leaveRecord.amendFailed',
  'ljudi.leaveRecord.remove',
  'ljudi.leaveRecord.removeName',
  'ljudi.leaveRecord.removePrompt',
  'ljudi.leaveRecord.removeConfirm',
  'ljudi.leaveRecord.removeCancel',
  'ljudi.leaveRecord.removing',
  'ljudi.leaveRecord.removed',
  'ljudi.leaveRecord.removeDenied',
  'ljudi.leaveRecord.removeFailed',
  'ljudi.leaveRecord.gone',
  // D723: a hand-off from a conflict that opened nothing, said on the card,
  // and the amend dialog's line when its od and do came from the conflict.
  'ljudi.leaveRecord.handoffGone',
  'ljudi.leaveRecord.handoffPrefilled',
  // THE 5.2b REVIEW: the removal prompt's form for a record not wholly in the
  // current leave year, naming the in-year part too, and the row's marker
  // while it is in amend mode.
  'ljudi.leaveRecord.removePromptInYear',
  // STORY 5.4e: the replacement guard — the line naming a replacement an
  // amend or a removal would leave rostered, and the line in its place when
  // the resolutions cannot be read.
  'ljudi.leaveRecord.replacementStays',
  // STORY 21.14 (the 21.7 deferral): a cover's assignment an amend or removal leaves behind.
  'ljudi.leaveRecord.coverStays',
  'ljudi.leaveRecord.replacementsUnknown',
  // STORY 5.2c: *Godišnji*, the viewer's own leave — the three tiles' labels
  // (the figures themselves render through `count.days`), the line a failed
  // read shows in place of the figures with its retry, and the viewer's own
  // line, worded to them, when they have never been on a team.
  'godisnji.allowance',
  'godisnji.used',
  'godisnji.balance',
  'godisnji.unavailable',
  'godisnji.unscheduled',
  'godisnji.retry',
  // STORY 7.15: the admin's overview on *Godišnji* — the lede, the table's
  // caption and five column names, the words for no team, the search box,
  // and the two empty sentences with the search's way out. The summary line
  // is a plural, listed above.
  'godisnji.overview.caption',
  'godisnji.overview.search',
  'godisnji.overview.person',
  'godisnji.overview.team',
  'godisnji.overview.allowance',
  'godisnji.overview.used',
  'godisnji.overview.balance',
  'godisnji.overview.noTeam',
  'godisnji.overview.noMatch',
  'godisnji.overview.clear',
  'godisnji.overview.none',
  // E884: the overview's Stanje chip — its text, ✕, picker and heading, its
  // five options and the five values its text says.
  'godisnji.overview.stateChip',
  'godisnji.overview.stateRemove',
  'godisnji.overview.statePicker',
  'godisnji.overview.stateHeading',
  'godisnji.overview.state.all',
  'godisnji.overview.state.onLeave',
  'godisnji.overview.state.recorded',
  'godisnji.overview.state.unrecorded',
  'godisnji.overview.state.negative',
  'godisnji.overview.stateValue.all',
  'godisnji.overview.stateValue.onLeave',
  'godisnji.overview.stateValue.recorded',
  'godisnji.overview.stateValue.unrecorded',
  'godisnji.overview.stateValue.negative',
  // STORY 9.3: a member requests leave — *Zatraži odsutnost*, the request
  // form's heading, lede, fields, preview labels and notes, its reasons and
  // refusals, *Pošalji* and *Odustani*; the sent line; and the member's own
  // requests on *Godišnji*: the heading, the empty and unavailable lines, a
  // row's labels and its range with its cost, the four status words,
  // *Povuci zahtjev* and its accessible name, the withdrawn line and the
  // withdrawal's three refusals. No "konflikt" anywhere (story 9.1).
  'godisnji.request.action',
  'godisnji.request.heading',
  'godisnji.request.back',
  'godisnji.request.lede',
  'godisnji.request.from',
  'godisnji.request.to',
  'godisnji.request.cost',
  'godisnji.request.balanceAfter',
  // STORY 13.7: why a requested half costs nothing on the review — its date
  // holds no working shift any more.
  'godisnji.request.halfNoShift',
  'godisnji.request.overlapNote',
  'godisnji.request.incomplete',
  'godisnji.request.reversed',
  'godisnji.request.tooLong',
  'godisnji.request.refused',
  'godisnji.request.type',
  'godisnji.request.typeUnchosen',
  // STORY 13.5b: the two reasons the member's half day is not sent, in the
  // member's own words.
  'godisnji.request.halfUnchosen',
  'godisnji.request.halfRefused',
  'godisnji.request.balanceUnchanged',
  'godisnji.request.submit',
  'godisnji.request.cancel',
  'godisnji.request.overlapsLeave',
  'godisnji.request.overlapsRequest',
  'godisnji.request.memberInactive',
  'godisnji.request.inPast',
  'godisnji.request.inPastReason',
  'godisnji.request.denied',
  'godisnji.request.failed',
  'godisnji.request.sent',
  'godisnji.request.listHeading',
  'godisnji.request.empty',
  'godisnji.request.listUnavailable',
  'godisnji.request.range',
  'godisnji.request.rangeCost',
  'godisnji.request.state',
  'godisnji.request.decidedOn',
  'godisnji.request.withdrawnOn',
  'godisnji.request.closedOn',
  'godisnji.request.recordAmended',
  'godisnji.request.recordRemoved',
  'godisnji.request.status.pending',
  'godisnji.request.status.approved',
  'godisnji.request.status.rejected',
  'godisnji.request.status.withdrawn',
  'godisnji.request.status.closedOnDeactivation',
  'godisnji.request.withdraw',
  'godisnji.request.withdrawName',
  'godisnji.request.withdrawn',
  'godisnji.request.withdrawNotPending',
  'godisnji.request.withdrawDenied',
  'godisnji.request.withdrawFailed',
  // STORY 5.3b: *Za odluku*, the conflicts queue — the true sentence an empty
  // queue states, the words a past row carries beside its dashed border, a
  // row's member and team, its shift type (with its times, or a type with
  // none in effect) and the causing record's range, and the line a refused
  // queue shows with its retry. The count is a plural, listed above.
  'zaOdluku.empty',
  'zaOdluku.past',
  'zaOdluku.who',
  'zaOdluku.detail',
  'zaOdluku.detailTimed',
  'zaOdluku.unavailable',
  'zaOdluku.retry',
  // STORY 5.4b: the resolution screen — the queue's status line once a
  // decision lands; the screen's heading, its place in the queue and ‹ ›
  // (named by the target's date, or plainly at an end); the facts (the
  // conflict's mark, the shift with or without times, who else works that
  // day, or nobody); the radio group's heading and hint, the one card's title
  // and sentence; the strip's three labels, the uncovered mark, the hours as
  // leave (or the empty mark when untimed) and the unchanged balance; the
  // save hint before and after a choice, Odustani, Spremi odluku and its
  // pending label; the line a conflict no longer open shows with its way
  // back, the unavailable line with its retry, and the three refusals.
  'zaOdluku.saved',
  'zaOdluku.resolution.heading',
  'zaOdluku.resolution.position',
  'zaOdluku.resolution.previous',
  'zaOdluku.resolution.previousNone',
  'zaOdluku.resolution.next',
  'zaOdluku.resolution.nextNone',
  'zaOdluku.resolution.mark',
  'zaOdluku.resolution.shiftTimed',
  'zaOdluku.resolution.shift',
  'zaOdluku.resolution.coworkers',
  'zaOdluku.resolution.noCoworkers',
  // Story 21.7: a shift with no team.
  'zaOdluku.resolution.coworkersNoTeam',
  'zaOdluku.resolution.noCoworkersNoTeam',
  'zaOdluku.resolution.choice',
  'zaOdluku.resolution.choiceHint',
  'zaOdluku.resolution.acceptTitle',
  'zaOdluku.resolution.acceptBody',
  'zaOdluku.resolution.acceptBodyNoTeam',
  'zaOdluku.resolution.coverageLabel',
  'zaOdluku.resolution.uncovered',
  // LEAVE IN DAYS (2026-10-10): the strip's middle term is named for whom it
  // is about, the absent member, since it reads a leave day on cards 1–2 and
  // hours of work on card 3; and its empty mark for a date that charges no day.
  'zaOdluku.resolution.absentLabel',
  'zaOdluku.resolution.noHours',
  'zaOdluku.resolution.noDays',
  'zaOdluku.resolution.balanceLabel',
  'zaOdluku.resolution.balanceUnchanged',
  'zaOdluku.resolution.hintChoose',
  'zaOdluku.resolution.hintRecorded',
  'zaOdluku.resolution.cancel',
  'zaOdluku.resolution.save',
  'zaOdluku.resolution.saving',
  'zaOdluku.resolution.missing',
  'zaOdluku.resolution.backToQueue',
  'zaOdluku.resolution.unavailable',
  'zaOdluku.resolution.retry',
  'zaOdluku.resolution.error.gone',
  'zaOdluku.resolution.error.denied',
  'zaOdluku.resolution.error.failed',
  // STORY 5.4c: the second card — its title and sentence, the replacement's
  // name in its strip — the picker's heading, its three group headings and
  // its nobody-to-add line, the hint while nobody is picked or nobody can be, the reason the
  // override is written with, the refusal naming a replacement already on the
  // shift, and the queue's status line naming the replacement.
  'zaOdluku.savedReplace',
  // STORY 9.4: one leave request's decision screen — its heading, the missing
  // and unavailable lines, the range, the absent member's line in place of
  // the figures, the decided line, *Odobri* and *Odbij*, the four refusals —
  // and the queue's status line for an approval or a rejection.
  'zaOdluku.savedRequestApproved',
  'zaOdluku.savedRequestRejected',
  // STORY 9.5: every queue item names its kind in words, on *Čeka odluku*,
  // *Odlučeno* and *Danas*: *Odsutnost u smjeni* and *Zahtjev za odsutnost*.
  'zaOdluku.kind.collision',
  'zaOdluku.kind.request',
  // STORY 12.4: an accepted swap waiting for an admin is the queue's third
  // kind, *Zamjena smjene*, on *Čeka odluku*, *Odlučeno* and *Danas*; its
  // rows, its decision screen (the preview's warnings, past and stale lines,
  // *Odobri* and *Odbij* with the approval's reason, the refusals, the
  // erasure confirmation's own words) and the queue's status line for an
  // approval or a rejection.
  'zaOdluku.kind.swap',
  'zaOdluku.savedSwapApproved',
  'zaOdluku.savedSwapRejected',
  'zaOdluku.swap.heading',
  'zaOdluku.swap.missing',
  'zaOdluku.swap.unavailable',
  'zaOdluku.swap.parties',
  'zaOdluku.swap.shift',
  'zaOdluku.swap.shifts',
  'zaOdluku.swap.status.waitingDecision',
  'zaOdluku.swap.status.waitingColleague',
  'zaOdluku.swap.status.approved',
  'zaOdluku.swap.status.rejected',
  'zaOdluku.swap.status.deactivated',
  'zaOdluku.swap.status.withdrawn',
  'zaOdluku.swap.status.declined',
  'zaOdluku.swap.previewHeading',
  'zaOdluku.swap.worksInstead',
  'zaOdluku.swap.hours',
  'zaOdluku.swap.onLeave',
  'zaOdluku.swap.previewUnknown',
  'zaOdluku.swap.past',
  'zaOdluku.swap.stale',
  'zaOdluku.swap.approve',
  'zaOdluku.swap.reject',
  'zaOdluku.swap.approvalReason',
  'zaOdluku.swap.changedLater',
  'zaOdluku.swap.notWaiting',
  'zaOdluku.swap.denied',
  'zaOdluku.swap.memberInactive',
  'zaOdluku.swap.taken',
  'zaOdluku.swap.archived',
  'zaOdluku.swap.failed',
  'zaOdluku.swap.unchecked',
  'zaOdluku.swap.retry',
  'zaOdluku.swap.erasures.kept',
  'zaOdluku.swap.erasures.back',
  'zaOdluku.request.heading',
  'zaOdluku.request.missing',
  'zaOdluku.request.unavailable',
  'zaOdluku.request.absent',
  'zaOdluku.request.range',
  'zaOdluku.request.type',
  'zaOdluku.request.memberGone',
  'zaOdluku.request.decided',
  'zaOdluku.request.approve',
  'zaOdluku.request.reject',
  'zaOdluku.request.notPending',
  'zaOdluku.request.approvalStale',
  'zaOdluku.request.memberInactive',
  'zaOdluku.request.denied',
  'zaOdluku.request.failed',
  'zaOdluku.resolution.replaceTitle',
  'zaOdluku.resolution.replaceBody',
  'zaOdluku.resolution.replaceReason',
  'zaOdluku.resolution.candidatesHeading',
  'zaOdluku.resolution.candidates.free',
  'zaOdluku.resolution.candidates.working',
  'zaOdluku.resolution.candidates.onLeave',
  // D717: a candidate's line with the real continuous duty the shift would make.
  'zaOdluku.resolution.candidates.continuous',
  'zaOdluku.resolution.noCandidates',
  // STORY 21.13 (UX-DR77): *Predložene zamjene*, and the none line with a role and with none.
  'zaOdluku.resolution.suggestions',
  'zaOdluku.resolution.suggestionsNone',
  'zaOdluku.resolution.suggestionsNoneAny',
  'zaOdluku.resolution.replacementShown',
  'zaOdluku.resolution.hintChooseReplacement',
  'zaOdluku.resolution.hintNoCandidates',
  'zaOdluku.resolution.error.taken',
  // STORY 5.4d: the third card — its title, its three sentences (the leave
  // starts later, ends earlier, or is removed), the absent member working in
  // its strip and their hours as work — the hint once it is chosen, with a
  // date or for a removal, and the member page's way back to the conflicts.
  'zaOdluku.resolution.amendTitle',
  'zaOdluku.resolution.amendBodyStarts',
  'zaOdluku.resolution.amendBodyEnds',
  'zaOdluku.resolution.amendBodyRemoves',
  'zaOdluku.resolution.amendWorks',
  // D726: that some of the days a later start drops are already past.
  'zaOdluku.resolution.amendDropsPast',
  'zaOdluku.resolution.hoursAsWork',
  'zaOdluku.resolution.hintAmend',
  'zaOdluku.resolution.hintAmendRemove',
  'ljudi.form.backToConflicts',
  // STORY 5.5d: a conflict back because its replacement no longer applies —
  // the line that says to remove it in the calendar and decide again, which a
  // refusal on the held key repeats.
  'zaOdluku.resolution.held',
  // The same as Spremi's hint, "Ukloni je u kalendaru" a link to the day's month.
  'zaOdluku.resolution.heldHint',
  'zaOdluku.resolution.heldAction',
  // STORY 21.13 (the 21.7 deferral): a key a cover's assignment holds, removed in *Ručni raspored*.
  'zaOdluku.resolution.heldAssignment',
  'zaOdluku.resolution.heldAssignmentAction',
  // STORY 21.14 (R16.4, UX-DR77): *Pokrij cijelo odsustvo* — its opener, its
  // dialog, a date's lines, *Što se mijenja*, the refusals, and a superseded
  // decision's cover line. The three plural lines are listed above.
  'zaOdluku.cover.open',
  'zaOdluku.cover.openHint',
  'zaOdluku.cover.title',
  'zaOdluku.cover.close',
  'zaOdluku.cover.floaters',
  'zaOdluku.cover.floaterLine',
  'zaOdluku.cover.noFloaters',
  'zaOdluku.cover.noneCovered',
  'zaOdluku.cover.date',
  'zaOdluku.cover.reason.covered',
  'zaOdluku.cover.reason.inactive',
  'zaOdluku.cover.reason.onLeave',
  'zaOdluku.cover.reason.working',
  'zaOdluku.cover.reason.restGap',
  'zaOdluku.cover.reason.notCandidate',
  'zaOdluku.cover.reason.held',
  'zaOdluku.cover.cancel',
  'zaOdluku.cover.check',
  'zaOdluku.cover.previewTitle',
  'zaOdluku.cover.changed',
  'zaOdluku.cover.back',
  'zaOdluku.cover.save',
  'zaOdluku.cover.unavailable',
  'zaOdluku.cover.unchecked',
  'zaOdluku.cover.superseded',
  'zaOdluku.cover.error.gone',
  'zaOdluku.cover.error.none',
  'zaOdluku.cover.error.stale',
  'zaOdluku.cover.error.archived',
  'zaOdluku.cover.error.tooMany',
  // REVIEW PASS 1: the loading line, the none line with no role, the withdrawn
  // offer, and the write's taken and held lines of the cover's own.
  'zaOdluku.cover.loading',
  'zaOdluku.cover.noFloatersAny',
  'zaOdluku.cover.withdrawn',
  'zaOdluku.cover.error.taken',
  'zaOdluku.cover.error.held',
  // STORY 6.1a: *Danas* for the viewer — the heading's date subline; today's
  // three cases and the leave's range; the next shift's plain title, its
  // heading with the days (`count.days`, a plural listed above), the return
  // from leave, and the sentence when none falls within the horizon; the
  // week's heading and its link to the calendar; the line for a viewer with
  // no membership, and the unavailable line with its retry.
  'danas.dateLine',
  'danas.today.working',
  'danas.today.free',
  'danas.today.leave',
  'danas.today.leaveRange',
  'danas.next.title',
  'danas.next.heading',
  'danas.next.returnHeading',
  'danas.next.none',
  'danas.week.heading',
  'danas.week.link',
  'danas.unscheduled',
  'danas.unavailable',
  'danas.retry',
  // STORY 6.1b: what today's leave costs (`count.days`, a plural listed
  // above); the hours tile's kicker, one band's hours and the separator
  // between bands; the leave tile's kicker and its hint. The tiles'
  // unavailable sentences are *Sati*'s and *Godišnji*'s own.
  'danas.today.leaveCost',
  // C1 fix (retro 2026-10-09): a shift dated yesterday still running is
  // today's working case, its row marked `od jučer`.
  'danas.today.fromYesterday',
  // STORY 13.7: a half day today with its working shift — one line naming the
  // type and the absent half, with its cost when the type draws, and the
  // half's two words, lower case.
  'danas.today.halfLeave',
  'danas.today.halfLeaveCost',
  'danas.today.halfFirst',
  'danas.today.halfSecond',
  'danas.tiles.hoursKicker',
  'danas.tiles.band',
  'danas.tiles.separator',
  'danas.tiles.leaveKicker',
  'danas.tiles.leaveHint',
  // STORY 6.2: the duty-block — its kicker with the total, the headline
  // until the end or when it ended, the line with what remains or when it
  // starts, the progress, one end of the span, each leg's state in words,
  // and whose shift a leg is (own, a replacement naming the member, added).
  'danas.duty.kicker',
  'danas.duty.until',
  'danas.duty.ended',
  'danas.duty.remaining',
  'danas.duty.startsAt',
  'danas.duty.progress',
  'danas.duty.moment',
  'danas.duty.legDone',
  'danas.duty.legRunning',
  'danas.duty.legUpcoming',
  'danas.duty.noteOwn',
  'danas.duty.noteReplacing',
  'danas.duty.noteAdded',
  // SINCE STORY 6.3: an admin's Danas — the subtitle with its separators and each
  // status (working with or without times, on a duty, on leave, free, on no
  // team); *Treba tebe*'s heading, calm line, a row's date and shift, the two
  // badges and "Otvori konflikte (n)"; the coverage's heading, shift, three
  // phases, three absent states, full shift, none, off line and link; the
  // absences' heading, line and tomorrow's (each with or without a team),
  // none and link; the week's heading, region, team column, four cell names,
  // legend with its two entries and link; and the admin unavailable line.
  // From review: a working team with nobody rostered, the teams with no
  // rotation today, and a one-day absence's line and tomorrow's, each with or
  // without a team.
  // The past share and a coverage row's members are plurals, listed above.
  'danas.admin.subtitle',
  'danas.admin.separator',
  'danas.admin.listSeparator',
  'danas.admin.status.working',
  'danas.admin.status.workingUntimed',
  // E897: a working shift carried over from yesterday, marked as on the member's card.
  'danas.admin.status.workingFromYesterday',
  'danas.admin.status.duty',
  'danas.admin.status.leave',
  'danas.admin.status.free',
  'danas.admin.status.unscheduled',
  'danas.admin.needsYou.heading',
  'danas.admin.needsYou.calm',
  'danas.admin.needsYou.date',
  'danas.admin.needsYou.shiftTimed',
  'danas.admin.needsYou.shift',
  'danas.admin.needsYou.past',
  'danas.admin.needsYou.today',
  'danas.admin.needsYou.open',
  // STORY 11.4: *Premalo ljudi*, after *Treba tebe* while the minimum is set —
  // its heading, a row, `i još {n}` and its calendar link. Its count and calm
  // line are plurals.
  'danas.admin.shortStaffed.heading',
  'danas.admin.shortStaffed.row',
  'danas.admin.shortStaffed.more',
  'danas.admin.shortStaffed.open',
  'danas.admin.coverage.heading',
  'danas.admin.coverage.shiftTimed',
  'danas.admin.coverage.shift',
  'danas.admin.coverage.starts',
  'danas.admin.coverage.running',
  'danas.admin.coverage.ended',
  'danas.admin.coverage.absentUnresolved',
  'danas.admin.coverage.absentAccepted',
  'danas.admin.coverage.absentResolved',
  'danas.admin.coverage.full',
  'danas.admin.coverage.nobody',
  'danas.admin.coverage.noRotation',
  'danas.admin.coverage.none',
  'danas.admin.coverage.off',
  'danas.admin.coverage.link',
  'danas.admin.absent.heading',
  'danas.admin.absent.line',
  'danas.admin.absent.lineNoTeam',
  'danas.admin.absent.lineDay',
  'danas.admin.absent.lineDayNoTeam',
  'danas.admin.absent.tomorrow',
  'danas.admin.absent.tomorrowNoTeam',
  'danas.admin.absent.tomorrowDay',
  'danas.admin.absent.tomorrowDayNoTeam',
  'danas.admin.absent.none',
  'danas.admin.absent.link',
  'danas.admin.week.heading',
  'danas.admin.week.region',
  'danas.admin.week.team',
  'danas.admin.week.cellTimed',
  'danas.admin.week.cell',
  'danas.admin.week.cellTimedConflict',
  'danas.admin.week.cellConflict',
  'danas.admin.week.legend',
  'danas.admin.week.legendType',
  'danas.admin.week.legendConflict',
  // STORY 11.3: a short-staffed week cell's name ends `premalo ljudi`, and the
  // legend lists the mark beside its glyph.
  'danas.admin.week.cellShortStaffed',
  'danas.admin.week.legendShortStaffed',
  'danas.admin.week.link',
  'danas.admin.unavailable',
  // STORY 7.11: the member page as facts and dialogs. The header — the
  // person's name is the title, so its fallback, the subline's separator and
  // the status badge's two words; every dialog's close. The *Osnovni podaci*
  // card, its edit button (and the name it announces) and its dialog; the
  // allowance's action on the leave card, its dialog and its notice; the
  // leave card's year heading and *Pravo*; the status dialog's titles and
  // its final button, the action itself; the team dialog's title, its
  // description, the placeholder and the current team's option, its Spremi
  // and the placeholder's refusal; the *Prijava* card and its line.
  'ljudi.page.heading',
  'ljudi.page.separator',
  'ljudi.page.active',
  'ljudi.page.inactive',
  'ljudi.page.close',
  'ljudi.basics.heading',
  'ljudi.basics.edit',
  'ljudi.basics.editName',
  'ljudi.basics.dialogHeading',
  'ljudi.basics.noEmail',
  'ljudi.allowance.change',
  'ljudi.allowance.changeName',
  'ljudi.allowance.dialogHeading',
  'ljudi.allowance.saved',
  // STORY 13.3b: the allowance field's hint, naming the leave year it sets.
  'ljudi.allowance.validFrom',
  'ljudi.leaveRecord.allowance',
  'ljudi.leaveRecord.headingYear',
  'ljudi.leaveRecord.headingYears',
  'ljudi.status.deactivateAction',
  'ljudi.status.reactivateAction',
  // STORY 7.13c: the deactivation's final button with its date.
  'ljudi.status.deactivateActionFrom',
  'ljudi.status.deactivateHeading',
  'ljudi.status.reactivateHeading',
  'smjene.membership.change',
  'smjene.membership.dialogHeading',
  'smjene.membership.now',
  'smjene.membership.nowPosition',
  'smjene.membership.nowNone',
  'smjene.membership.choose',
  'smjene.membership.currentChoice',
  'smjene.membership.save',
  'smjene.membership.error.unpicked',
  'ljudi.form.signInHeading',
  'ljudi.form.signInLine',
  'ljudi.form.resetAction',
  // STORY 7.12: the leave dialog. Its opener (and the name it announces) and
  // both dialog titles, which replace the card's inline headings and the
  // amend's busy word; the cancel; the amend's *Što se mijenja* with *Bilo* and
  // *Sada* and the range-and-cost line under each; a conflict's line, a
  // group's sentence, and the preview's none and unknown states.
  'ljudi.leaveRecord.record',
  'ljudi.leaveRecord.recordName',
  'ljudi.leaveRecord.recordDialogHeading',
  'ljudi.leaveRecord.amendDialogHeading',
  'ljudi.leaveRecord.cancel',
  'ljudi.leaveRecord.changes',
  'ljudi.leaveRecord.before',
  'ljudi.leaveRecord.after',
  'ljudi.leaveRecord.rangeCost',
  'ljudi.leaveRecord.conflictLine',
  'ljudi.leaveRecord.conflictsGroup',
  'ljudi.leaveRecord.conflictsNone',
  'ljudi.leaveRecord.conflictsUnknown',
  // STORY 7.16: *Za odluku*'s two tabs, *Čeka odluku* (with its count, shown at
  // zero too) and *Odlučeno*, and the Odlučeno list — its empty sentence, the
  // line for an entry whose day is no longer worked, the decision per kind (a
  // replacement with or without the person's name), and who decided it and
  // when, with the words for an admin who is no longer a member.
  'zaOdluku.tabs.label',
  'zaOdluku.tabs.unresolved',
  'zaOdluku.tabs.unresolvedCount',
  'zaOdluku.tabs.resolved',
  'zaOdluku.resolved.empty',
  'zaOdluku.resolved.shiftGone',
  'zaOdluku.resolved.accept_uncovered',
  'zaOdluku.resolved.replace_member',
  'zaOdluku.resolved.replace_memberUnknown',
  'zaOdluku.resolved.amend_leave',
  'zaOdluku.resolved.decided',
  'zaOdluku.resolved.actorGone',
  // STORY 7.18: Organizacija as facts and dialogs. The *Profil* and *Vrijeme i
  // godina* headings; `Promijeni` and `Uredi` with the names they announce
  // (the three on *Profil* are also their dialogs' titles); every dialog's
  // close and the saved
  // line; the logo's two facts in words and the chosen file; the accent's
  // UX-DR5 rule and the line while nothing is chosen; the zone's locked word
  // and the reason it is locked (FR-8); the leave year's label and its start;
  // and the fire-rank setting's label and what switching it off keeps. And the
  // rotation history's close, now that it is a dialog behind a header button.
  'organization.profileHeading',
  'organization.timeHeading',
  'organization.change',
  'organization.edit',
  'organization.close',
  'organization.saved',
  'organization.changeName',
  'organization.changeLogo',
  'organization.changeAccent',
  'organization.editLeaveYear',
  'organization.editFireRanks',
  'organization.logoImage',
  'organization.logoMark',
  'organization.logoChosen',
  'organization.accentRule',
  'organization.accentChoose',
  'organization.timezoneLocked',
  'organization.timezoneReason',
  'organization.leaveYear',
  'organization.leaveYearStartsOn',
  // Deferred work from 7.18: the leave dialog's current leave year, and the
  // *Satni pojasi* facts card's bands label, value and way to the editor.
  'organization.leaveYearCurrent',
  'organization.hourBandsBands',
  'organization.hourBandsBandsValue',
  'organization.hourBandsOpen',
  'organization.hourBandsOpenLabel',
  'organization.fireRanksUse',
  'organization.fireRanksHint',
  'rotation.builder.history.close',
  // DEFERRED-WORK SWEEP (members polish): the retry beside each admin list's
  // and edit screen's read failure, and the hint under the status dialog's date.
  'ljudi.error.retry',
  'smjene.error.retry',
  'organization.hourBands.error.retry',
  'rotation.shiftTypes.error.retry',
  'rotation.builder.error.retry',
  'ljudi.status.dateHint',
  // DECISION 16: the team dialog's *Što se mijenja* — its heading, and the
  // last shift in the team left and the first in the team joined, each with
  // or without the type's range.
  'smjene.membership.changes',
  'smjene.membership.lastIn',
  'smjene.membership.lastInNoRange',
  'smjene.membership.firstIn',
  'smjene.membership.firstInNoRange',
  // STORY 8.1: the update notice in the root shell — a new version is ready,
  // and *Osvježi* is the member's tap that applies it.
  'update.available',
  'update.refresh',
  // STORY 8.2: the as-of note under Danas's and Kalendar's headings while
  // their whole snapshot is drawn offline from the device.
  'offline.asOf',
  // STORY 8.3a: the offline write note beside a gated write control, and
  // its sign-in wording.
  'offline.needsConnection',
  'offline.signInNeedsConnection',
  // STORY 10.1: the leave decision email, rendered by the `notify` Edge
  // Function from its pinned copy of this namespace (never by the SPA).
  'obavijesti.leaveRequestApproved.subject',
  'obavijesti.leaveRequestApproved.body',
  'obavijesti.leaveRequestApproved.action',
  'obavijesti.leaveRequestRejected.subject',
  'obavijesti.leaveRequestRejected.body',
  'obavijesti.leaveRequestRejected.action',
  // STORY 10.2: the other events' emails, rendered by `notify` as above.
  'obavijesti.leaveRecorded.subject',
  'obavijesti.leaveRecorded.body',
  'obavijesti.leaveRecorded.action',
  'obavijesti.leaveRecordChanged.subject',
  'obavijesti.leaveRecordChanged.body',
  'obavijesti.leaveRecordChanged.action',
  'obavijesti.leaveRecordRemoved.subject',
  'obavijesti.leaveRecordRemoved.body',
  'obavijesti.leaveRecordRemoved.action',
  'obavijesti.rosterPutOn.subject',
  'obavijesti.rosterPutOn.body',
  'obavijesti.rosterPutOn.action',
  'obavijesti.rosterPutOnChanged.subject',
  'obavijesti.rosterPutOnChanged.body',
  'obavijesti.rosterPutOnChanged.action',
  'obavijesti.rosterPutOnRemoved.subject',
  'obavijesti.rosterPutOnRemoved.body',
  'obavijesti.rosterPutOnRemoved.action',
  'obavijesti.rosterTakenOff.subject',
  'obavijesti.rosterTakenOff.body',
  'obavijesti.rosterTakenOff.action',
  'obavijesti.rosterTakenOffChanged.subject',
  'obavijesti.rosterTakenOffChanged.body',
  'obavijesti.rosterTakenOffChanged.action',
  'obavijesti.rosterTakenOffRemoved.subject',
  'obavijesti.rosterTakenOffRemoved.body',
  'obavijesti.rosterTakenOffRemoved.action',
  'obavijesti.teamShiftTypeSet.subject',
  'obavijesti.teamShiftTypeSet.body',
  'obavijesti.teamShiftTypeSet.action',
  'obavijesti.teamShiftTypeChanged.subject',
  'obavijesti.teamShiftTypeChanged.body',
  'obavijesti.teamShiftTypeChanged.action',
  'obavijesti.teamShiftTypeRemoved.subject',
  'obavijesti.teamShiftTypeRemoved.body',
  'obavijesti.teamShiftTypeRemoved.action',
  'obavijesti.rotationChanges.subject',
  'obavijesti.rotationChanges.body',
  'obavijesti.rotationChanges.action',
  'obavijesti.rotationChangeCancelled.subject',
  'obavijesti.rotationChangeCancelled.body',
  'obavijesti.rotationChangeCancelled.action',
  'obavijesti.leaveRequestCreated.subject',
  'obavijesti.leaveRequestCreated.body',
  'obavijesti.leaveRequestCreated.action',
  // STORY 12.3b: a swap proposed to the addressee, and its answer to the
  // proposer, rendered by `notify` as above.
  'obavijesti.swapRequestProposed.subject',
  'obavijesti.swapRequestProposed.body',
  'obavijesti.swapRequestProposed.action',
  'obavijesti.swapRequestAccepted.subject',
  'obavijesti.swapRequestAccepted.body',
  'obavijesti.swapRequestAccepted.action',
  'obavijesti.swapRequestDeclined.subject',
  'obavijesti.swapRequestDeclined.body',
  'obavijesti.swapRequestDeclined.action',
  // STORY 12.4b: an accepted swap waiting for every admin, and its decision
  // to both members, rendered by `notify` as above.
  'obavijesti.swapRequestWaiting.subject',
  'obavijesti.swapRequestWaiting.body',
  'obavijesti.swapRequestWaiting.action',
  'obavijesti.swapRequestApproved.subject',
  'obavijesti.swapRequestApproved.body',
  'obavijesti.swapRequestApproved.action',
  'obavijesti.swapRequestRejected.subject',
  'obavijesti.swapRequestRejected.body',
  'obavijesti.swapRequestRejected.action',
  // EPIC 12 RETRO (R6): a two-way swap's notice, naming the return shift too,
  // rendered by `notify` in place of its code's own message.
  'obavijesti.swapRequestProposedWithReturn.subject',
  'obavijesti.swapRequestProposedWithReturn.body',
  'obavijesti.swapRequestProposedWithReturn.action',
  'obavijesti.swapRequestAcceptedWithReturn.subject',
  'obavijesti.swapRequestAcceptedWithReturn.body',
  'obavijesti.swapRequestAcceptedWithReturn.action',
  'obavijesti.swapRequestDeclinedWithReturn.subject',
  'obavijesti.swapRequestDeclinedWithReturn.body',
  'obavijesti.swapRequestDeclinedWithReturn.action',
  'obavijesti.swapRequestApprovedWithReturn.subject',
  'obavijesti.swapRequestApprovedWithReturn.body',
  'obavijesti.swapRequestApprovedWithReturn.action',
  'obavijesti.swapRequestRejectedWithReturn.subject',
  'obavijesti.swapRequestRejectedWithReturn.body',
  'obavijesti.swapRequestRejectedWithReturn.action',
  // STORY 13.7b: a half day's leave notice, naming the half after the range,
  // rendered by `notify` in place of its code's own message.
  'obavijesti.leaveRequestApprovedHalfFirst.subject',
  'obavijesti.leaveRequestApprovedHalfFirst.body',
  'obavijesti.leaveRequestApprovedHalfFirst.action',
  'obavijesti.leaveRequestApprovedHalfSecond.subject',
  'obavijesti.leaveRequestApprovedHalfSecond.body',
  'obavijesti.leaveRequestApprovedHalfSecond.action',
  'obavijesti.leaveRequestRejectedHalfFirst.subject',
  'obavijesti.leaveRequestRejectedHalfFirst.body',
  'obavijesti.leaveRequestRejectedHalfFirst.action',
  'obavijesti.leaveRequestRejectedHalfSecond.subject',
  'obavijesti.leaveRequestRejectedHalfSecond.body',
  'obavijesti.leaveRequestRejectedHalfSecond.action',
  'obavijesti.leaveRecordedHalfFirst.subject',
  'obavijesti.leaveRecordedHalfFirst.body',
  'obavijesti.leaveRecordedHalfFirst.action',
  'obavijesti.leaveRecordedHalfSecond.subject',
  'obavijesti.leaveRecordedHalfSecond.body',
  'obavijesti.leaveRecordedHalfSecond.action',
  'obavijesti.leaveRecordChangedHalfFirst.subject',
  'obavijesti.leaveRecordChangedHalfFirst.body',
  'obavijesti.leaveRecordChangedHalfFirst.action',
  'obavijesti.leaveRecordChangedHalfSecond.subject',
  'obavijesti.leaveRecordChangedHalfSecond.body',
  'obavijesti.leaveRecordChangedHalfSecond.action',
  'obavijesti.leaveRecordRemovedHalfFirst.subject',
  'obavijesti.leaveRecordRemovedHalfFirst.body',
  'obavijesti.leaveRecordRemovedHalfFirst.action',
  'obavijesti.leaveRecordRemovedHalfSecond.subject',
  'obavijesti.leaveRecordRemovedHalfSecond.body',
  'obavijesti.leaveRecordRemovedHalfSecond.action',
  'obavijesti.leaveRequestCreatedHalfFirst.subject',
  'obavijesti.leaveRequestCreatedHalfFirst.body',
  'obavijesti.leaveRequestCreatedHalfFirst.action',
  'obavijesti.leaveRequestCreatedHalfSecond.subject',
  'obavijesti.leaveRequestCreatedHalfSecond.body',
  'obavijesti.leaveRequestCreatedHalfSecond.action',
  // STORY 10.3. The line every email ends with, linking to `/obavijesti`.
  // STORY 21.27 (UX-DR85): each message's button label (`.action`, above),
  // the footer as a reason naming the organization and the settings line,
  // and the HTML part's own words: the brand (the mark's alt, the wordmark)
  // and the line before the link written out.
  'obavijesti.footer.reason',
  'obavijesti.footer.settings',
  'obavijesti.email.brand',
  'obavijesti.email.fallback',
  // STORY 10.3. The notification settings screen, its *Više* row, and the
  // organization's email-notifications card.
  'shell.notifications',
  'shell.notificationsDescription',
  'postavkeObavijesti.heading',
  'postavkeObavijesti.ledeMember',
  'postavkeObavijesti.ledeAdmin',
  'postavkeObavijesti.organizationOffAdmin',
  'postavkeObavijesti.email',
  'postavkeObavijesti.address',
  'postavkeObavijesti.noAddress',
  'postavkeObavijesti.organizationOff',
  'postavkeObavijesti.choice',
  'postavkeObavijesti.on',
  'postavkeObavijesti.off',
  'postavkeObavijesti.statusOn',
  'postavkeObavijesti.statusOff',
  'postavkeObavijesti.loading',
  'postavkeObavijesti.unavailable',
  'postavkeObavijesti.retry',
  'postavkeObavijesti.saveFailed',
  'organization.editEmailNotifications',
  'organization.emailNotifications',
  'organization.emailNotificationsUse',
  'organization.emailNotificationsOn',
  'organization.emailNotificationsOff',
  'organization.emailNotificationsHint',
  'organization.emailNotificationsStatusOn',
  'organization.emailNotificationsStatusOff',
  // STORY 11.1. Minimum members on *Organizacija*: the card, its `Uredi`,
  // not set, the hint, the two saved lines and the dialog's refusal.
  'organization.editMinimumMembers',
  'organization.minimumMembers',
  'organization.minimumMembersNotSet',
  'organization.minimumMembersHint',
  'organization.minimumMembersStatusSet',
  'organization.minimumMembersStatusNotSet',
  'organization.error.minimumMembers',
  // STORY 13.4. The carry-over setting on *Organizacija*: the card (its
  // heading and the dialog's title), its `Uredi`, the cap's label and hint,
  // the expiry's group label, its day and month labels and empty choices, the
  // first year's label and hint, none, its saved line and the refusal (the fact and
  // the set line are plurals, above).
  'organization.carryOver',
  'organization.editCarryOver',
  'organization.carryOverMaxDays',
  'organization.carryOverMaxDaysHint',
  'organization.carryOverExpiry',
  'organization.carryOverExpiryDay',
  'organization.carryOverExpiryMonth',
  'organization.carryOverExpiryDayEmpty',
  'organization.carryOverExpiryMonthEmpty',
  'organization.carryOverFirstYear',
  'organization.carryOverFirstYearHint',
  'organization.carryOverNone',
  'organization.carryOverStatusNone',
  'organization.error.carryOver',
  // STORY 13.4b. The *Preneseno* label on the overview and the member card,
  // and the overview cell's bare number when nothing lapsed.
  'godisnji.overview.carried',
  'ljudi.leaveRecord.carried',
  'godisnji.overview.carriedCell.kept',
  // STORY 11.2. The short-staffed block in every *Što se mijenja* a save that
  // can cause one has: its heading, a row, `i još {n}`, the neutral line when
  // it cannot be checked, and a resolution strip's words for a short shift.
  'popunjenost.heading',
  'popunjenost.row',
  'popunjenost.more',
  'popunjenost.unknown',
  'popunjenost.short',
  // STORY 11.3. The day detail's line while the shift is short:
  // `Premalo ljudi: rade 2 od najmanje 3`.
  'popunjenost.dayShort',
  // STORY 10.4. The push section of the settings screen: this device's
  // on/off, and what it says on iOS before install, without support, and
  // with the permission blocked.
  'postavkeObavijesti.pushHeading',
  'postavkeObavijesti.pushLede',
  'postavkeObavijesti.pushChoice',
  'postavkeObavijesti.pushIosInstall',
  'postavkeObavijesti.pushUnsupported',
  'postavkeObavijesti.pushDenied',
  'postavkeObavijesti.pushStatusOn',
  'postavkeObavijesti.pushStatusOff',
  'postavkeObavijesti.pushNotConfigured',
  // STORY 17.1 (UX-DR57): *Podsjetnici*, the third card on `/obavijesti`: the
  // six leads in their order, the limit line, the reminder email switch, the
  // channel line (or that none is available), why email reminders are not
  // sent, and the card's own states, its retry and its save failure included
  // (review 1: all of the card's copy in `reminders`).
  'reminders.heading',
  'reminders.lede',
  'reminders.leadsLabel',
  'reminders.lead.h1',
  'reminders.lead.h2',
  'reminders.lead.h3',
  'reminders.lead.h6',
  'reminders.lead.h12',
  'reminders.lead.eveningBefore',
  'reminders.limit',
  'reminders.emailChoice',
  'reminders.off',
  'reminders.channelBoth',
  'reminders.channelPush',
  'reminders.channelEmail',
  'reminders.channelNone',
  'reminders.channelNoneEmailOn',
  'reminders.emailNoAddress',
  'reminders.emailOrganizationOff',
  'reminders.emailOff',
  'reminders.emailUnreachable',
  'reminders.saved',
  'reminders.loading',
  'reminders.unavailable',
  'reminders.retry',
  'reminders.saveFailed',
  // STORY 17.3 (AD-18, UX-DR57): the reminder itself, rendered by `notify`
  // from its pinned copy (`PODSJETNICI`): `Za {n} h radiš: …` and `Sutra
  // radiš: …`, each linking to the day, and the email's footer pointing to
  // *Obavijesti → Podsjetnici*. The team is its own name, never "tim".
  'reminders.notice.hours.subject',
  'reminders.notice.hours.body',
  'reminders.notice.hours.action',
  'reminders.notice.eveningBefore.subject',
  'reminders.notice.eveningBefore.body',
  'reminders.notice.eveningBefore.action',
  // STORY 21.2 (AD-18 as amended): a Personal Shift counted with no team.
  'reminders.notice.hoursNoTeam.subject',
  'reminders.notice.hoursNoTeam.body',
  'reminders.notice.hoursNoTeam.action',
  'reminders.notice.eveningBeforeNoTeam.subject',
  'reminders.notice.eveningBeforeNoTeam.body',
  'reminders.notice.eveningBeforeNoTeam.action',
  // STORY 21.27: the reminder's footer, a reason and the settings line.
  'reminders.notice.footer.reason',
  'reminders.notice.footer.settings',
  // STORY 12.2. A member proposes a swap: *Predloži zamjenu* in the day
  // detail's footer and the surface's heading, back link and lede; the given
  // shift, the colleague and return fields with their options, hint and the
  // line an option a live roster key holds reads; the preview's prompt, its
  // blocked line, heading, both "who works" lines, both hours lines, a month
  // in the locative (`filter.monthIn.*`), "no change" and the note when the
  // viewer's leave cannot be read; *Pošalji* and *Odustani*; the nine
  // refusals; the notice
  // for a shift that is not the viewer's, the unavailable line, and the
  // status line on *Kalendar*, with the return shift where there was one.
  // No "konflikt" anywhere (story 9.1).
  'kalendar.swap.action',
  // Story 21.8: the teamless Personal Shift's own *Predloži zamjenu*, named by its date.
  'kalendar.swap.actionOn',
  'kalendar.swap.heading',
  'kalendar.swap.back',
  'kalendar.swap.lede',
  'kalendar.swap.given',
  'kalendar.swap.shiftLine',
  'kalendar.swap.colleague',
  'kalendar.swap.colleagueNone',
  'kalendar.swap.noColleagues',
  'kalendar.swap.returnShift',
  'kalendar.swap.returnNone',
  'kalendar.swap.returnHint',
  'kalendar.swap.taken',
  // Story 21.8: a Personal Shift's taker already holds an assignment that date.
  'kalendar.swap.takerAssigned',
  'kalendar.swap.chooseColleague',
  'kalendar.swap.blocked',
  'kalendar.swap.takerAssignedBlocked',
  'kalendar.swap.previewHeading',
  'kalendar.swap.worksInstead',
  'kalendar.swap.youWorkInstead',
  'kalendar.swap.hoursYou',
  'kalendar.swap.hoursOf',
  'kalendar.swap.leaveUnknown',
  'kalendar.swap.noChange',
  'kalendar.swap.submit',
  'kalendar.swap.cancel',
  'kalendar.swap.duplicate',
  'kalendar.swap.denied',
  'kalendar.swap.invalid',
  'kalendar.swap.failed',
  'kalendar.swap.givenGone',
  'kalendar.swap.returnGone',
  'kalendar.swap.noColleague',
  'kalendar.swap.colleagueGone',
  'kalendar.swap.notOwn',
  'kalendar.swap.unavailable',
  'kalendar.swap.sent',
  'kalendar.swap.sentWithReturn',
  // STORY 12.3. The colleague answers, and either member withdraws: the day
  // detail's mark on a shift the viewer already proposed and the proposal
  // surface's notice for it; *Zamjene* on *Danas* — its heading, a row's
  // shift, colleague and return lines from either side, the eight status
  // words, *Datum je prošao*, the stale line, *Prihvati*, *Odbij* and
  // *Povuci* with their accessible names, and what each says landed or
  // refused. The addressee's consequence reuses the proposal preview's words.
  // No "konflikt" anywhere (story 9.1).
  'kalendar.swap.proposedMark',
  'kalendar.swap.alreadyProposed',
  'danas.swaps.heading',
  'danas.swaps.shift',
  'danas.swaps.toColleague',
  'danas.swaps.fromColleague',
  'danas.swaps.returnYours',
  'danas.swaps.returnTheirs',
  'danas.swaps.status.waitingYou',
  'danas.swaps.status.waitingColleague',
  'danas.swaps.status.waitingDecision',
  'danas.swaps.status.declined',
  'danas.swaps.status.withdrawn',
  'danas.swaps.status.approved',
  'danas.swaps.status.rejected',
  'danas.swaps.status.deactivated',
  'danas.swaps.past',
  'danas.swaps.stale',
  'danas.swaps.staleWithdraw',
  'danas.swaps.unknownTeam',
  'danas.swaps.accept',
  'danas.swaps.decline',
  'danas.swaps.withdraw',
  'danas.swaps.acceptName',
  'danas.swaps.declineName',
  'danas.swaps.withdrawName',
  'danas.swaps.accepted',
  'danas.swaps.declined',
  'danas.swaps.withdrawn',
  'danas.swaps.notOpen',
  'danas.swaps.denied',
  'danas.swaps.failed',
  // STORY 13.1b. *Vrste odsutnosti* on *Organizacija*: the card, its `Dodaj`
  // and each row's `Uredi`, the one add-or-edit dialog, what a row says about
  // drawing, annual leave's hint, the two saved lines, the read failure and
  // the eight write refusals.
  'organization.absenceTypes.heading',
  'organization.absenceTypes.add',
  'organization.absenceTypes.addLabel',
  'organization.absenceTypes.edit',
  'organization.absenceTypes.editLabel',
  'organization.absenceTypes.addHeading',
  'organization.absenceTypes.editHeading',
  'organization.absenceTypes.name',
  'organization.absenceTypes.drawsLabel',
  'organization.absenceTypes.draws',
  'organization.absenceTypes.doesNotDraw',
  'organization.absenceTypes.annualHint',
  'organization.absenceTypes.drawsHint',
  'organization.absenceTypes.close',
  'organization.absenceTypes.cancel',
  'organization.absenceTypes.save',
  'organization.absenceTypes.added',
  'organization.absenceTypes.saved',
  'organization.absenceTypes.error.unavailable',
  'organization.absenceTypes.error.nameEmpty',
  'organization.absenceTypes.error.nameTooLong',
  'organization.absenceTypes.error.nameTaken',
  'organization.absenceTypes.error.drawsRequired',
  'organization.absenceTypes.error.annualDraws',
  'organization.absenceTypes.error.stale',
  'organization.absenceTypes.error.refused',
  'organization.absenceTypes.error.saveUnavailable',
  // STORY 21.12: *Poslovi* — the job roles card, its dialog, archive and
  // restore; the member page's *Posao* fact and picker; *Ljudi*'s *Posao*
  // chip; and the change history's record, field and unknown-role words.
  'organization.jobRoles.heading',
  'organization.jobRoles.add',
  'organization.jobRoles.addLabel',
  'organization.jobRoles.edit',
  'organization.jobRoles.editLabel',
  'organization.jobRoles.archive',
  'organization.jobRoles.archiveLabel',
  'organization.jobRoles.restore',
  'organization.jobRoles.restoreLabel',
  'organization.jobRoles.archived',
  'organization.jobRoles.none',
  'organization.jobRoles.addHeading',
  'organization.jobRoles.editHeading',
  'organization.jobRoles.name',
  'organization.jobRoles.close',
  'organization.jobRoles.cancel',
  'organization.jobRoles.save',
  'organization.jobRoles.added',
  'organization.jobRoles.saved',
  'organization.jobRoles.archivedDone',
  'organization.jobRoles.restoredDone',
  'organization.jobRoles.rowError',
  'organization.jobRoles.error.unavailable',
  'organization.jobRoles.error.nameEmpty',
  'organization.jobRoles.error.nameTooLong',
  'organization.jobRoles.error.nameControl',
  'organization.jobRoles.error.nameTaken',
  'organization.jobRoles.error.stale',
  'organization.jobRoles.error.refused',
  'organization.jobRoles.error.saveUnavailable',
  // STORY 21.17: *Blagdani* — the card, its year, its dialogs, the import's
  // proposal and *Što se mijenja*, the refusals and confirmations, and the
  // fourteen official names; and the team dialog's *Ne radi na blagdane*.
  'organization.holidays.heading',
  'organization.holidays.yearShown',
  'organization.holidays.yearPrevious',
  'organization.holidays.yearNext',
  'organization.holidays.add',
  'organization.holidays.import',
  'organization.holidays.importNone',
  'organization.holidays.importBefore',
  'organization.holidays.none',
  'organization.holidays.rowDate',
  'organization.holidays.rename',
  'organization.holidays.renameLabel',
  'organization.holidays.remove',
  'organization.holidays.removeLabel',
  'organization.holidays.addHeading',
  'organization.holidays.renameHeading',
  'organization.holidays.date',
  'organization.holidays.name',
  'organization.holidays.pastWarning',
  'organization.holidays.close',
  'organization.holidays.cancel',
  'organization.holidays.next',
  'organization.holidays.save',
  'organization.holidays.added',
  'organization.holidays.renamed',
  'organization.holidays.removed',
  'organization.holidays.erasureFree',
  'organization.holidays.preview.title',
  'organization.holidays.preview.ledeAdd',
  'organization.holidays.preview.ledeRemove',
  'organization.holidays.preview.proposed',
  'organization.holidays.preview.proposedRow',
  'organization.holidays.preview.stored',
  'organization.holidays.preview.past',
  'organization.holidays.preview.teamsHeading',
  'organization.holidays.preview.teamLost',
  'organization.holidays.preview.teamGained',
  'organization.holidays.preview.noTeams',
  'organization.holidays.preview.back',
  'organization.holidays.preview.save',
  'organization.holidays.preview.importSave',
  'organization.holidays.preview.removeSave',
  'organization.holidays.error.unavailable',
  'organization.holidays.error.dateEmpty',
  'organization.holidays.error.nameEmpty',
  'organization.holidays.error.nameTooLong',
  'organization.holidays.error.nameControl',
  'organization.holidays.error.taken',
  'organization.holidays.error.stale',
  'organization.holidays.error.nothingNew',
  'organization.holidays.error.noImport',
  'organization.holidays.error.refused',
  'organization.holidays.error.saveUnavailable',
  'organization.holidays.error.unchecked',
  'organization.holidays.error.dateInvalid',
  'organization.holidays.preview.changed',
  'organization.holidays.preview.noOffTeams',
  'organization.holidays.national.NEW_YEAR',
  'organization.holidays.national.EPIPHANY',
  'organization.holidays.national.EASTER_SUNDAY',
  'organization.holidays.national.EASTER_MONDAY',
  'organization.holidays.national.LABOUR_DAY',
  'organization.holidays.national.STATEHOOD_DAY',
  'organization.holidays.national.CORPUS_CHRISTI',
  'organization.holidays.national.ANTI_FASCIST_STRUGGLE_DAY',
  'organization.holidays.national.VICTORY_DAY',
  'organization.holidays.national.ASSUMPTION_DAY',
  'organization.holidays.national.ALL_SAINTS_DAY',
  'organization.holidays.national.REMEMBRANCE_DAY',
  'organization.holidays.national.CHRISTMAS_DAY',
  'organization.holidays.national.ST_STEPHENS_DAY',
  'smjene.offOnHolidays.label',
  'smjene.offOnHolidays.hint',
  'smjene.offOnHolidays.archivedOn',
  'smjene.offOnHolidays.archivedOff',
  'smjene.offOnHolidays.savedOn',
  'smjene.offOnHolidays.savedOff',
  'smjene.offOnHolidays.preview.title',
  'smjene.offOnHolidays.preview.ledeOn',
  'smjene.offOnHolidays.preview.ledeOff',
  'smjene.offOnHolidays.preview.noHolidays',
  'smjene.offOnHolidays.preview.back',
  'smjene.offOnHolidays.preview.save',
  'smjene.offOnHolidays.error.stale',
  'smjene.offOnHolidays.error.refused',
  'smjene.offOnHolidays.error.saveUnavailable',
  'smjene.offOnHolidays.error.unchecked',
  // STORY 21.20 (0082): a team's own minimum, *Najmanje ljudi* (UX-DR79), and *Danas*'s calm line when
  // the teams' minimums differ.
  'smjene.minimum.label',
  'smjene.minimum.hint',
  'smjene.minimum.hintNotSet',
  'smjene.minimum.hintUnknown',
  'smjene.minimum.save',
  'smjene.minimum.saved',
  'smjene.minimum.savedNotSet',
  'smjene.minimum.archived',
  'smjene.minimum.archivedNotSet',
  'smjene.minimum.preview.title',
  'smjene.minimum.preview.lede',
  'smjene.minimum.preview.ledeNotSet',
  'smjene.minimum.preview.window',
  'smjene.minimum.preview.clearedHeading',
  'smjene.minimum.preview.clearedRow',
  'smjene.minimum.preview.changed',
  'smjene.minimum.preview.back',
  'smjene.minimum.preview.save',
  'smjene.minimum.error.invalid',
  'smjene.minimum.error.stale',
  'smjene.minimum.error.refused',
  'smjene.minimum.error.saveUnavailable',
  'smjene.minimum.error.unchecked',
  'danas.admin.shortStaffed.calmEach',
  'ljudi.jobRole.label',
  'ljudi.jobRole.none',
  // STORY 21.13 (UX-DR77): the member page's *Zamjena* card, its dialog and refusals.
  'ljudi.floater.title',
  'ljudi.floater.change',
  'ljudi.floater.changeNamed',
  'ljudi.floater.none',
  'ljudi.floater.any',
  'ljudi.floater.factsLoading',
  'ljudi.floater.rolesUnknown',
  'ljudi.floater.dialogHeading',
  'ljudi.floater.flag',
  'ljudi.floater.flagHint',
  'ljudi.floater.rolesLegend',
  'ljudi.floater.rolesHint',
  'ljudi.floater.noRoles',
  'ljudi.floater.rolesLoading',
  'ljudi.floater.rolesUnavailable',
  'ljudi.floater.saved',
  'ljudi.floater.error.denied',
  'ljudi.floater.error.failed',
  'ljudi.floater.error.partial',
  'ljudi.floater.error.stale',
  'ljudi.chip.role',
  'ljudi.chip.roleAll',
  'ljudi.chip.removeRole',
  'ljudi.chip.rolePicker',
  'ljudi.chip.roleHeading',
  'ljudi.chip.allRoles',
  'history.record.jobRole',
  // STORY 21.10 (0079): a member's schedule version.
  'history.record.scheduleVersion',
  // STORY 21.16 (0080): an organization's holiday, and a team's off-on-holidays flag.
  'history.record.holiday',
  'history.field.offOnHolidays',
  // STORY 21.13 (0084): a role a floater covers, and a member's floater flag.
  'history.record.floaterRole',
  'history.field.isFloater',
  'history.field.jobRole',
  'history.value.unknownJobRole',
  // STORY 14.2: *Povijest promjena* — its lede, columns, chips, period
  // choices, the record, action, field and value words its rows are built
  // from, the authors, the reconstructed badge, where history begins, and
  // the offline, unavailable, empty and filtered lines.
  'history.caption',
  'history.column.time',
  'history.column.author',
  'history.column.kind',
  'history.column.subject',
  'history.column.changes',
  'history.change',
  'history.added',
  'history.removedValue',
  'history.noChanges',
  'history.time',
  'history.kindLine',
  'history.reconstructed',
  'history.markerBadge',
  'history.markerSubject',
  'history.begins',
  'history.beginsOrganization',
  'history.empty',
  'history.filtered',
  'history.offline',
  'history.unavailable',
  'history.retry',
  // EPIC 14 RETRO A9: the rows are drawn in steps — *Prikaži još*, and the
  // line that says how many of them are drawn.
  'history.more',
  'history.partial',
  // STORY 14.3: *Izvezi u PDF* — the action, the label it wears while the
  // file is built, the line a failed build shows, the file's name, and the
  // document's header lines, *Bilo* and *Sada* columns and page footer.
  'history.export.action',
  'history.export.pending',
  'history.export.failed',
  'history.export.fileName',
  'history.export.organization',
  'history.export.period',
  'history.export.generated',
  'history.export.page',
  'history.export.before',
  'history.export.after',
  // EPIC 14 RETRO A9 (PDF): *(nastavak)* on a row continuing an entry too tall
  // for one page, and the note when a character the font lacks was replaced.
  'history.export.continued',
  'history.export.glyphNote',
  'history.chip.period',
  'history.chip.member',
  'history.chip.memberAll',
  'history.chip.team',
  'history.chip.teamAll',
  'history.chip.kind',
  'history.chip.kindAll',
  'history.remove.period',
  'history.remove.member',
  'history.remove.team',
  'history.remove.kind',
  'history.picker.period',
  'history.picker.member',
  'history.picker.team',
  'history.picker.kind',
  'history.heading.period',
  'history.heading.member',
  'history.heading.team',
  'history.heading.kind',
  'history.all.member',
  'history.all.team',
  'history.all.kind',
  'history.period.days7',
  'history.period.days30',
  'history.period.days90',
  'history.period.days365',
  'history.period.month',
  'history.author.departed',
  'history.author.service',
  'history.author.system',
  'history.record.organization',
  'history.record.member',
  'history.record.memberStatus',
  'history.record.teamMembership',
  'history.record.team',
  'history.record.hourBand',
  'history.record.shiftType',
  'history.record.shiftTypeVersion',
  'history.record.rotationPattern',
  'history.record.rotationStep',
  'history.record.rotationAssignment',
  'history.record.shiftTypeOverride',
  'history.record.rosterOverride',
  'history.record.leaveRecord',
  'history.record.conflictResolution',
  'history.record.leaveRequest',
  'history.record.leaveRequestDecision',
  'history.record.swapRequest',
  'history.record.swapRequestDecision',
  'history.record.absenceType',
  'history.record.leaveAllowance',
  'history.record.other',
  'history.action.added',
  'history.action.changed',
  'history.action.deleted',
  'history.action.removed',
  'history.action.confirmed',
  'history.action.answered',
  'history.action.closed',
  'history.action.archived',
  'history.action.restored',
  'history.action.amended',
  'history.action.decided',
  'history.action.historyBegins',
  'history.field.name',
  'history.field.shortName',
  'history.field.slug',
  'history.field.description',
  'history.field.address',
  'history.field.contactEmail',
  'history.field.organizationType',
  'history.field.timezone',
  'history.field.locale',
  'history.field.leaveYearStartMonth',
  'history.field.leaveYearStartDay',
  'history.field.brandAccent',
  'history.field.logoPath',
  'history.field.usesFireRanks',
  'history.field.emailNotifications',
  'history.field.minimumMembers',
  'history.field.carryOverMaxDays',
  'history.field.carryOverExpiryMonth',
  'history.field.carryOverExpiryDay',
  'history.field.carryOverFirstLeaveYear',
  'history.field.onboardingDismissed',
  // STORY 22.1 (0086): whether the organization is a personal account.
  'history.field.personal',
  'history.field.username',
  'history.field.email',
  'history.field.role',
  'history.field.fireRank',
  'history.field.leaveAllowanceDays',
  'history.field.member',
  'history.field.memberOut',
  'history.field.memberIn',
  'history.field.proposer',
  'history.field.addressee',
  'history.field.team',
  'history.field.returnTeam',
  // Story 21.8 (0083): a swap's Personal Shift sides.
  'history.field.givenPersonal',
  'history.field.returnPersonal',
  'history.field.returnShiftType',
  'history.field.active',
  'history.field.position',
  'history.field.archived',
  'history.field.isWorking',
  'history.field.shiftType',
  'history.field.startTime',
  'history.field.endTime',
  'history.field.effectiveFrom',
  'history.field.anchorDate',
  'history.field.date',
  'history.field.returnDate',
  'history.field.during',
  'history.field.half',
  'history.field.absenceType',
  'history.field.drawsAllowance',
  'history.field.kind',
  // STORY 21.10 (0079): a schedule version's source.
  'history.field.scheduleSource',
  'history.field.reason',
  // STORY 21.2 (0077): a personal assignment's note, an audited column.
  'history.field.note',
  'history.field.answer',
  'history.field.outcome',
  'history.field.leaveYear',
  'history.field.days',
  'history.enum.roleAdmin',
  'history.enum.roleMember',
  'history.enum.outcomeApproved',
  'history.enum.outcomeRejected',
  'history.enum.outcomeDeactivated',
  'history.enum.answerAccepted',
  'history.enum.answerDeclined',
  'history.enum.kindAcceptUncovered',
  'history.enum.kindReplaceMember',
  'history.enum.kindAmendLeave',
  'history.enum.halfFirst',
  'history.enum.halfSecond',
  // STORY 21.10 (0079): the three schedule sources.
  'history.enum.scheduleSourceTeam',
  'history.enum.scheduleSourcePersonal',
  'history.enum.scheduleSourceManual',
  'history.value.yes',
  'history.value.no',
  'history.value.range',
  'history.value.unknownMember',
  'history.value.unknownTeam',
  'history.value.unknownShiftType',
  'history.value.unknownAbsenceType',
  // EPIC 14 RETRO A4: every real change names a field — the derived status
  // line and its six words, the rotation pattern, offset step and roster
  // override fields, and their values in words (a step, an override, one
  // side of an override, and the neutral words for one saved before the read).
  'history.field.status',
  'history.field.rotationPattern',
  'history.field.offsetStep',
  'history.field.rosterOverride',
  'history.field.returnRosterOverride',
  'history.enum.statusCurrent',
  'history.enum.statusOpen',
  'history.enum.statusConfirmed',
  'history.enum.statusAnswered',
  'history.enum.statusClosed',
  'history.enum.statusRemoved',
  'history.value.rotationStep',
  'history.value.rosterOverride',
  'history.value.rosterOverrideIn',
  'history.value.rosterOverrideOut',
  'history.value.earlierStep',
  'history.value.earlierPattern',
  'history.value.earlierRosterOverride',
  // Its review: a rotation step's ordinal has its own label, and two sides
  // that differ but read alike are marked as the earlier and the new value.
  'history.field.stepPosition',
  'history.value.differsBefore',
  'history.value.differsAfter',
  // STORY 18.3: the loan dialog (UX-DR58) in the `loans` namespace, and the
  // lent member's notification (`LOAN_MADE`, mirrored in `notify`). Every one
  // says the Team as *tim*, never `smjen`.
  'loans.lend',
  'loans.lendName',
  'loans.dialogHeading',
  'loans.now',
  'loans.nowNone',
  'loans.team',
  'loans.choose',
  'loans.from',
  'loans.to',
  'loans.reason',
  'loans.reasonHint',
  'loans.changes',
  'loans.lost',
  'loans.lostNoRange',
  'loans.gained',
  'loans.gainedNoRange',
  'loans.more',
  'loans.double',
  'loans.restGap',
  'loans.inertHeading',
  'loans.inertSwap',
  'loans.inertOut',
  'loans.inertIn',
  'loans.unknownMember',
  'loans.inertNote',
  'loans.cancel',
  'loans.save',
  'loans.confirm',
  'loans.saved',
  'loans.error.unpicked',
  'loans.error.from',
  'loans.error.to',
  'loans.error.order',
  'loans.error.reason',
  'loans.error.stale',
  'loans.error.archived',
  'loans.error.home',
  'loans.error.overlap',
  'loans.error.denied',
  'loans.error.failed',
  'obavijesti.loanMade.subject',
  'obavijesti.loanMade.body',
  'obavijesti.loanMade.action',
  // STORY 18.4: the loan's amend and removal (FR-91) — the card's list and its
  // notices, the amend dialog's fields and switch — and the member's two
  // notifications (`LOAN_CHANGED`, `LOAN_REMOVED`, mirrored in `notify`); the
  // team archive's refusal while a loan to it is current. Still *tim*, never
  // `smjen`, in `loans`; `smjene.error.lentTo` says *tim* too, though its
  // namespace says `Smjena` (review: a loan's copy never calls a team `smjen`).
  'loans.amended',
  'loans.removed',
  'loans.listHeading',
  'loans.listItem',
  'loans.unknownTeam',
  'loans.amend',
  'loans.amendName',
  'loans.amendHeading',
  'loans.reasonKeepHint',
  'loans.endToday',
  'loans.remove',
  'loans.removeHint',
  'loans.confirmRemoval',
  'loans.error.unchanged',
  'obavijesti.loanChanged.subject',
  'obavijesti.loanChanged.body',
  'obavijesti.loanChanged.action',
  'obavijesti.loanRemoved.subject',
  'obavijesti.loanRemoved.body',
  'obavijesti.loanRemoved.action',
  // STORY 21.2 (0077, E-3): one notice per member per personal-assignment save.
  'obavijesti.scheduleAssigned.subject',
  'obavijesti.scheduleAssigned.body',
  'obavijesti.scheduleAssigned.action',
  // STORY 21.10 (0079, E-3): SCHEDULE_SOURCE_CHANGED, one message per source.
  'obavijesti.scheduleSourceTeam.subject',
  'obavijesti.scheduleSourceTeam.body',
  'obavijesti.scheduleSourceTeam.action',
  'obavijesti.scheduleSourcePersonal.subject',
  'obavijesti.scheduleSourcePersonal.body',
  'obavijesti.scheduleSourcePersonal.action',
  'obavijesti.scheduleSourceManual.subject',
  'obavijesti.scheduleSourceManual.body',
  'obavijesti.scheduleSourceManual.action',
  'smjene.error.lentTo',
  // Story 18.5: where a loan is said (UX-DR59) — the mark under the loan team,
  // the member's own notice, the directory's line — the hours source and the
  // change history's record. A team is *tim*, never `smjena`.
  'loans.mark.lentFrom',
  'loans.mark.lentFromNone',
  'loans.mark.with',
  'loans.mark.ahead',
  'loans.mark.now',
  'sati.explain.source.loan',
  // Story 21.1: a Personal Shift's hours source (`osobni raspored`).
  'sati.explain.source.personal',
  'history.record.loan',
  // STORY 16.1 (UX-DR56): the month's print — *Ispiši* and the printed
  // header's title, *Moj raspored*'s filter in words and the time printed.
  'print.action',
  'print.title',
  'print.own',
  'print.ownNoTeam',
  'print.printedAt',
  // STORY 16.5 (UX-DR54, UX-DR55): *Kalendar na mobitelu* — its *Više* row,
  // the link (created once, its warning, *Prikaži*, *Kopiraj*, the Google and
  // Apple buttons and steps, the state and last fetch, regenerate and turn
  // off), the two fixed notes, the month download, the member page's card,
  // and the change history's record.
  'feed.nav.name',
  'feed.nav.description',
  'feed.heading',
  'feed.linkHeading',
  'feed.lede',
  'feed.create',
  'feed.loading',
  'feed.unavailable',
  'feed.retry',
  'feed.on',
  'feed.lastFetched',
  'feed.neverFetched',
  'feed.fetched',
  'feed.refused',
  'feed.masked',
  'feed.member.refused',
  'feed.revisitNote',
  'feed.created',
  'feed.warningTitle',
  'feed.warning',
  'feed.urlLabel',
  'feed.show',
  'feed.hide',
  'feed.copy',
  'feed.copied',
  'feed.copyFailed',
  'feed.google.heading',
  'feed.google.add',
  'feed.google.newTab',
  'feed.google.step1',
  'feed.google.step2',
  'feed.google.step3',
  'feed.google.step4',
  'feed.google.step5',
  'feed.apple.heading',
  'feed.apple.add',
  'feed.apple.step1',
  'feed.apple.step2',
  'feed.googleLag',
  'feed.omits',
  'feed.regenerate',
  'feed.regeneratePrompt',
  'feed.regenerateConfirm',
  'feed.turnOff',
  'feed.turnOffPrompt',
  'feed.turnOffConfirm',
  'feed.turnedOff',
  'feed.cancel',
  'feed.writeFailed',
  'feed.download.heading',
  'feed.download.lede',
  'feed.download.action',
  'feed.download.unavailable',
  'feed.download.failed',
  'feed.download.empty',
  'feed.download.started',
  'feed.member.heading',
  'feed.member.on',
  'feed.member.off',
  'feed.member.turnOff',
  'feed.member.turnOffPrompt',
  'feed.member.turnOffConfirm',
  'feed.member.turnedOff',
  'feed.member.unavailable',
  'feed.member.unknown',
  'history.record.calendarFeed',
  // STORY 19.1 (AD-21, D-S4): the Croatian Auth email GoTrue sends, built into
  // `dist/auth-email/*.html` by `apps/web/src/lib/auth-email.ts`; each
  // `subject` is also the compose's `GOTRUE_MAILER_SUBJECTS_*`
  // (`test/auth-email.test.ts`). No screen says these.
  'signup.email.confirmation.subject',
  'signup.email.confirmation.heading',
  'signup.email.confirmation.body',
  'signup.email.confirmation.action',
  'signup.email.confirmation.ignore',
  'signup.email.recovery.subject',
  'signup.email.recovery.heading',
  'signup.email.recovery.body',
  'signup.email.recovery.action',
  'signup.email.recovery.ignore',
  'signup.email.emailChange.subject',
  'signup.email.emailChange.heading',
  'signup.email.emailChange.body',
  'signup.email.emailChange.action',
  'signup.email.emailChange.ignore',
  'signup.email.expiry',
  'signup.email.fallback',
  // STORY 21.27: why the Auth email came, its footer.
  'signup.email.reason',
  // STORY 19.2 (UX-DR60, UX-DR62–64): `/registracija`, the one neutral
  // answer, email sign-in on *Prijava*, an unconfirmed sign-in, recovery,
  // `/potvrda` and the `/postavljanje` placeholder.
  'signup.heading',
  'signup.lede',
  'signup.member.heading',
  'signup.member.body',
  // STORY 22.1 (UX-DR86): signup is personal; the way for companies.
  'signup.business',
  // STORY 22.5 (UX-DR89, O2): the sentence under the form, its two links and
  // the new tab told to a screen reader.
  'signup.legal.accept',
  'signup.legal.terms',
  'signup.legal.privacyLead',
  'signup.legal.privacy',
  'signup.legal.end',
  'signup.legal.newTab',
  // STORY 22.2 (AD-29, UX-DR87): a personal account's own words: its two
  // destinations, *Moj turnus*'s lede, *Postavke*'s, the empty day and month
  // with no team, Danas's and the duty's lines with no team, the printed
  // sheet and Sati's explanation with no team, and the email footers' reason
  // naming no organization.
  'danas.duty.noteAddedAlone',
  'danas.duty.noteOwnAlone',
  'danas.unscheduledPersonal',
  'kalendar.day.noShift',
  'kalendar.noSchedule',
  'mojTurnus.lede',
  // STORY 22.3 (UX-DR88): *Moj turnus*'s three blocks — *Moje smjene*'s several-at-once form, the
  // turnus in the person's own words with its four weeks, *Pojedinačni dani* — and *Gotovo → Kalendar*;
  // and *Danas*'s *Upiši svoj turnus* with its *Sakrij* dialog.
  'mojTurnus.types.title',
  'mojTurnus.types.open',
  'mojTurnus.types.heading',
  'mojTurnus.types.lede',
  'mojTurnus.types.row',
  'mojTurnus.types.addRow',
  'mojTurnus.types.removeRow',
  'mojTurnus.types.save',
  'mojTurnus.types.error.repeated',
  'mojTurnus.turnus.title',
  'mojTurnus.turnus.none',
  'mojTurnus.turnus.set',
  'mojTurnus.turnus.change',
  'mojTurnus.turnus.unknown',
  'mojTurnus.turnus.saved',
  'mojTurnus.turnus.error.unchanged',
  'mojTurnus.turnus.error.failed',
  'mojTurnus.turnus.source.personal',
  'mojTurnus.turnus.source.manual',
  'mojTurnus.turnus.hint.personal',
  'mojTurnus.turnus.hint.manual',
  'mojTurnus.turnus.startHint',
  'mojTurnus.turnus.fourWeeks',
  'mojTurnus.turnus.day',
  'mojTurnus.turnus.dayNone',
  'mojTurnus.turnus.dayOff',
  'mojTurnus.turnus.dayAssigned',
  'mojTurnus.day.title',
  'mojTurnus.day.open',
  'mojTurnus.day.hint',
  'mojTurnus.day.lede',
  'mojTurnus.day.date',
  'mojTurnus.day.value',
  'mojTurnus.day.choose',
  'mojTurnus.day.off',
  'mojTurnus.day.clear',
  'mojTurnus.day.clearHint',
  'mojTurnus.day.close',
  'mojTurnus.day.dismiss',
  'mojTurnus.day.next',
  'mojTurnus.day.saved',
  'mojTurnus.day.error.noDate',
  'mojTurnus.day.error.noValue',
  'mojTurnus.day.error.inactive',
  'mojTurnus.day.error.unchanged',
  'mojTurnus.day.error.followsTurnus',
  'mojTurnus.day.error.unchecked',
  'mojTurnus.done',
  'onboarding.personal.title',
  'onboarding.personal.lede',
  'onboarding.personal.listLabel',
  'onboarding.personal.shiftTypesLeft',
  'onboarding.personal.turnusLeft',
  'onboarding.personal.open',
  'onboarding.personal.dialogTitle',
  'onboarding.personal.dialogBody',
  'nav.mojTurnus',
  'nav.postavke',
  'obavijesti.footer.personalReason',
  'organization.personalLede',
  'print.ownPersonal',
  'reminders.notice.footer.personalReason',
  'sati.explain.personalLeaveLine',
  'sati.explain.personalLine',
  'shell.description.mojTurnus',
  'shell.description.postavke',
  'signup.form.email',
  'signup.form.emailHint',
  'signup.form.password',
  'signup.form.submit',
  'signup.form.pending',
  'signup.form.haveAccount',
  'signup.form.signIn',
  'signup.form.error.address',
  'signup.form.error.password',
  'signup.form.error.passwordLong',
  'signup.error.throttled',
  'signup.error.unavailable',
  'signup.sent.heading',
  'signup.sent.body',
  'signup.sent.typed',
  'signup.sent.correct',
  'signup.sent.note',
  'signup.sent.resend',
  'signup.sent.resendIn',
  // STORY 19.4 (D10): the resend's wait, said once as its description.
  'signup.sent.resendWait',
  'signup.sent.resent',
  'signup.signIn.organizationHint',
  'signup.signIn.error',
  'signup.signIn.register',
  'signup.signIn.registerLink',
  'signup.unconfirmed.heading',
  'signup.unconfirmed.body',
  'signup.unconfirmed.resend',
  'signup.unconfirmed.pending',
  'signup.unconfirmed.note',
  'signup.unconfirmed.back',
  'signup.forgot.emailBody',
  'signup.forgot.emailLink',
  'signup.recover.heading',
  'signup.recover.lede',
  'signup.recover.submit',
  'signup.recover.pending',
  'signup.recover.username',
  'signup.recover.sent',
  'signup.recover.typed',
  'signup.recover.error.address',
  'signup.confirm.heading',
  'signup.confirm.lede',
  'signup.confirm.submit',
  // Review 2 of 19.3: an email-change link's own lede and press.
  'signup.confirm.changeLede',
  'signup.confirm.changeSubmit',
  'signup.confirm.pending',
  'signup.confirm.confirmed',
  'signup.confirm.error.unavailable',
  'signup.dead.heading',
  'signup.dead.body',
  'signup.dead.next',
  'signup.dead.signIn',
  'signup.dead.recover',
  'signup.recovery.heading',
  'signup.recovery.lede',
  'signup.recovery.submit',
  'signup.recovery.pending',
  'signup.recovery.error.notSaved',
  'signup.recovery.error.refused',
  // STORY 19.3 (UX-DR66): step 1 of `/postavljanje`, *Nova organizacija*;
  // since story 22.1 (UX-DR86) *Tvoji podaci*, with no organization name, slug or type.
  'signup.setup.heading',
  'signup.setup.lede',
  'signup.setup.signedInAs',
  'signup.setup.signOut',
  'signup.setup.signOutError',
  'signup.setup.timezone',
  'signup.setup.timezoneDevice',
  'signup.setup.timezoneConfirmed',
  'signup.setup.timezoneConfirm',
  'signup.setup.timezoneChoose',
  'signup.setup.timezoneHint',
  'signup.setup.locale',
  'signup.setup.localeValue',
  // STORY 22.1: a personal account's type, 0086's constant (the scaffold pins them equal).
  'signup.setup.personalType',
  'signup.setup.leaveStart',
  'signup.setup.leaveDay',
  'signup.setup.leaveMonth',
  'signup.setup.choose',
  'signup.setup.adminName',
  'signup.setup.allowance',
  'signup.setup.allowanceHint',
  'signup.setup.submit',
  'signup.setup.pending',
  'signup.setup.error.timezone',
  'signup.setup.error.leaveStart',
  'signup.setup.error.adminName',
  'signup.setup.error.allowance',
  'signup.setup.error.tryLater',
  'signup.setup.error.timezoneUnknown',
  'signup.setup.error.unavailable',
  'signup.setup.error.routing',
  // STORY 19.4: the onboarding namespace, the O3 refusals and the fresh organization's empty states.
  'danas.admin.coverage.noTeam',
  'danas.admin.coverage.noTeamNext',
  'ljudi.alone',
  'ljudi.form.levelChoose',
  'ljudi.form.error.levelUnpicked',
  'ljudi.form.error.allowanceEmpty',
  'organization.hourBands.empty',
  'organization.hourBands.emptyNext',
  'rotation.shiftTypes.empty',
  'rotation.shiftTypes.emptyNext',
  'rotation.shiftTypes.kindChoose',
  'rotation.shiftTypes.error.kindMissing',
  'rotation.builder.error.effectiveUnchosen',
  'smjene.empty',
  'smjene.emptyNext',
  'onboarding.frame.label',
  'onboarding.frame.exit',
  'onboarding.frame.railHeading',
  'onboarding.frame.railLabel',
  'onboarding.frame.progress',
  'onboarding.frame.allSteps',
  'onboarding.frame.sheetHeading',
  'onboarding.frame.sheetLine',
  'onboarding.frame.close',
  'onboarding.frame.back',
  'onboarding.frame.skip',
  'onboarding.frame.next',
  'onboarding.frame.unavailable',
  'onboarding.frame.retry',
  'onboarding.step.organization',
  'onboarding.step.hourBands',
  'onboarding.step.teams',
  'onboarding.step.shiftTypes',
  'onboarding.step.rotation',
  'onboarding.step.members',
  'onboarding.step.done',
  'onboarding.state.created',
  'onboarding.state.set',
  'onboarding.state.unset',
  'onboarding.hourBands.explainerTitle',
  'onboarding.hourBands.explainerBody',
  'onboarding.hourBands.example',
  'onboarding.teams.lede',
  'onboarding.teams.explainerTitle',
  'onboarding.teams.explainerBody',
  'onboarding.teams.example',
  'onboarding.shiftTypes.lede',
  'onboarding.shiftTypes.explainerTitle',
  'onboarding.shiftTypes.explainerBody',
  'onboarding.shiftTypes.example',
  'onboarding.rotation.lede',
  'onboarding.rotation.explainerTitle',
  'onboarding.rotation.explainerBody',
  'onboarding.rotation.example',
  'onboarding.rotation.missing',
  'onboarding.rotation.missingTeam',
  'onboarding.rotation.missingWorkingType',
  'onboarding.rotation.missingLink',
  'onboarding.rotation.missingNote',
  'onboarding.rotation.unavailable',
  'onboarding.rotation.typesHeading',
  'onboarding.rotation.typesNote',
  'onboarding.members.lede',
  'onboarding.members.explainerTitle',
  'onboarding.members.explainerBody',
  'onboarding.members.example',
  'onboarding.members.signInLink',
  'onboarding.members.copy',
  'onboarding.members.copied',
  'onboarding.members.copyFailed',
  'onboarding.members.signInHint',
  'onboarding.done.lede',
  'onboarding.done.finished',
  'onboarding.done.summaryLabel',
  'onboarding.done.organizationLine',
  'onboarding.done.rotationFrom',
  'onboarding.done.set',
  'onboarding.done.setLabel',
  'onboarding.done.toToday',
  'onboarding.done.resume',
  'onboarding.done.openCalendar',
  'onboarding.card.set',
  'onboarding.card.rotationLeft',
  'onboarding.card.listLabel',
  'onboarding.card.resume',
  'onboarding.card.hide',
  'onboarding.card.dialogTitle',
  'onboarding.card.dialogBody',
  'onboarding.card.dialogWhere',
  'onboarding.card.cancel',
  'onboarding.card.confirm',
  'onboarding.card.refused',
  'onboarding.card.calendarResume',
  // STORY 21.4: *Ručni raspored* (UX-DR72, UX-DR73) — the page, the grid, its
  // legend and its cells' names, the picker, the save bar, *Što se mijenja*
  // and the save's refusals; its destination and description; and the
  // history's words for a Personal Assignment.
  'nav.rucniRaspored',
  'shell.description.rucniRaspored',
  'history.record.personalAssignment',
  'history.action.planned',
  'history.field.assignmentKind',
  'history.enum.kindShift',
  'history.enum.kindOff',
  'history.value.assignmentShiftTeam',
  'history.value.assignmentOff',
  'history.value.assignmentNote',
  'rucniRaspored.loading',
  'rucniRaspored.failedMonth',
  'rucniRaspored.empty',
  'rucniRaspored.retry',
  'rucniRaspored.noTeam',
  'rucniRaspored.offMark',
  'rucniRaspored.countedMark',
  // STORY 21.6: *Dodaj smjenu* on the member page, and the grid's alert for a member with no row.
  'rucniRaspored.addShift.title',
  'rucniRaspored.addShift.hint',
  'rucniRaspored.addShift.date',
  'rucniRaspored.addShift.open',
  'rucniRaspored.addShift.cancel',
  'rucniRaspored.addShift.close',
  'rucniRaspored.addShift.noRow',
  'rucniRaspored.column.person',
  'rucniRaspored.source.team',
  // STORY 21.10: a row on its own rotation.
  'rucniRaspored.source.personal',
  // STORY 21.10 (UX-DR75): *Raspored osobe* on the member page — its card, its form and its *Što se mijenja*.
  'rasporedOsobe.title',
  'rasporedOsobe.change',
  'rasporedOsobe.unknown',
  'rasporedOsobe.now',
  'rasporedOsobe.scheduled',
  'rasporedOsobe.since',
  'rasporedOsobe.withPattern',
  'rasporedOsobe.run',
  'rasporedOsobe.runSeparator',
  'rasporedOsobe.cancel',
  'rasporedOsobe.cancelNamed',
  'rasporedOsobe.savedSet',
  'rasporedOsobe.savedCancel',
  'rasporedOsobe.source.team',
  'rasporedOsobe.source.personal',
  'rasporedOsobe.source.manual',
  'rasporedOsobe.hint.team',
  'rasporedOsobe.hint.personal',
  'rasporedOsobe.hint.manual',
  'rasporedOsobe.sourceHeading',
  'rasporedOsobe.from',
  'rasporedOsobe.fromHint',
  'rasporedOsobe.pattern',
  'rasporedOsobe.choose',
  'rasporedOsobe.newPattern',
  'rasporedOsobe.steps',
  'rasporedOsobe.stepType',
  'rasporedOsobe.stepCount',
  'rasporedOsobe.removeStep',
  'rasporedOsobe.addStep',
  'rasporedOsobe.start',
  'rasporedOsobe.startOption',
  'rasporedOsobe.startHint',
  'rasporedOsobe.close',
  'rasporedOsobe.dismiss',
  'rasporedOsobe.next',
  'rasporedOsobe.preview.title',
  'rasporedOsobe.preview.ledeSet',
  'rasporedOsobe.preview.ledeCancel',
  'rasporedOsobe.preview.window',
  'rasporedOsobe.preview.back',
  'rasporedOsobe.preview.save',
  'rasporedOsobe.preview.cancelSave',
  'rasporedOsobe.error.unchosen',
  'rasporedOsobe.error.past',
  'rasporedOsobe.error.scheduled',
  'rasporedOsobe.error.taken',
  'rasporedOsobe.error.unchanged',
  'rasporedOsobe.error.noPattern',
  'rasporedOsobe.error.badRow',
  'rasporedOsobe.error.tooLong',
  'rasporedOsobe.error.archived',
  'rasporedOsobe.error.badStart',
  'rasporedOsobe.error.stale',
  'rasporedOsobe.error.failed',
  'rasporedOsobe.error.unchecked',
  'rucniRaspored.source.manual',
  'rucniRaspored.cell.label',
  'rucniRaspored.cell.today',
  'rucniRaspored.cell.empty',
  'rucniRaspored.cell.off',
  'rucniRaspored.cell.unknownType',
  'rucniRaspored.cell.assigned',
  'rucniRaspored.cell.rotation',
  'rucniRaspored.cell.counted',
  'rucniRaspored.cell.more',
  'rucniRaspored.cell.changed',
  'rucniRaspored.cell.separator',
  'rucniRaspored.cell.inactive',
  // Story 21.18: a cell a holiday emptied, in words.
  'rucniRaspored.cell.holiday',
  'rucniRaspored.cell.leave',
  'rucniRaspored.selectionHint',
  'rucniRaspored.legend.heading',
  'rucniRaspored.legend.entry',
  'rucniRaspored.legend.off',
  'rucniRaspored.legend.assigned',
  'rucniRaspored.legend.rotation',
  'rucniRaspored.legend.counted',
  'rucniRaspored.legend.more',
  'rucniRaspored.legend.inactive',
  // Story 21.7: the grid draws leave.
  'rucniRaspored.legend.leave',
  'rucniRaspored.legend.changed',
  'rucniRaspored.picker.titleOne',
  'rucniRaspored.picker.lede',
  'rucniRaspored.picker.types',
  'rucniRaspored.picker.off',
  'rucniRaspored.picker.clear',
  'rucniRaspored.picker.clearHint',
  'rucniRaspored.picker.team',
  'rucniRaspored.picker.ownTeam',
  'rucniRaspored.picker.close',
  'rucniRaspored.bar.none',
  'rucniRaspored.bar.save',
  'rucniRaspored.bar.discard',
  'rucniRaspored.unchecked',
  'rucniRaspored.retryCheck',
  'rucniRaspored.confirm',
  'rucniRaspored.error.stale',
  'rucniRaspored.error.archived',
  'rucniRaspored.error.tooMany',
  'rucniRaspored.error.denied',
  'rucniRaspored.error.failed',
  'rucniRaspored.phone.person',
  'rucniRaspored.preview.title',
  'rucniRaspored.preview.close',
  'rucniRaspored.preview.back',
  'rucniRaspored.preview.save',
  'rucniRaspored.preview.nothing',
  'rucniRaspored.preview.lost',
  'rucniRaspored.preview.lostNoRange',
  'rucniRaspored.preview.lostNoTeam',
  'rucniRaspored.preview.lostNoTeamNoRange',
  'rucniRaspored.preview.gained',
  'rucniRaspored.preview.gainedNoRange',
  'rucniRaspored.preview.gainedNoTeam',
  'rucniRaspored.preview.gainedNoTeamNoRange',
  'rucniRaspored.preview.more',
  'rucniRaspored.preview.shift',
  'rucniRaspored.preview.shiftNoTeam',
  'rucniRaspored.preview.double',
  'rucniRaspored.preview.restGap',
  'rucniRaspored.preview.newConflict',
  'rucniRaspored.preview.inertHeading',
  'rucniRaspored.preview.inertSwap',
  'rucniRaspored.preview.inertOut',
  'rucniRaspored.preview.inertIn',
  'rucniRaspored.preview.inertNote',
  'rucniRaspored.preview.unknownMember',
  // STORY 21.5: *Popuni uzorkom* and *Kopiraj*.
  'rucniRaspored.fill.open',
  'rucniRaspored.fill.title',
  'rucniRaspored.fill.lede',
  'rucniRaspored.fill.steps',
  'rucniRaspored.fill.choice',
  'rucniRaspored.fill.choose',
  'rucniRaspored.fill.off',
  'rucniRaspored.fill.count',
  'rucniRaspored.fill.times',
  'rucniRaspored.fill.remove',
  'rucniRaspored.fill.add',
  'rucniRaspored.fill.offset',
  'rucniRaspored.fill.offsetHint',
  'rucniRaspored.fill.offsetOption',
  'rucniRaspored.fill.offsetEmpty',
  'rucniRaspored.fill.from',
  'rucniRaspored.fill.to',
  'rucniRaspored.fill.submit',
  'rucniRaspored.copy.open',
  'rucniRaspored.copy.title',
  'rucniRaspored.copy.lede',
  'rucniRaspored.copy.mode',
  'rucniRaspored.copy.week',
  'rucniRaspored.copy.month',
  'rucniRaspored.copy.sourceWeek',
  'rucniRaspored.copy.targetWeek',
  'rucniRaspored.copy.sourceMonth',
  'rucniRaspored.copy.targetMonth',
  'rucniRaspored.copy.monthOption',
  'rucniRaspored.copy.monthNote',
  'rucniRaspored.copy.submit',
  'rucniRaspored.plan.people',
  'rucniRaspored.plan.cancel',
  'rucniRaspored.plan.close',
  'rucniRaspored.plan.error.people',
  'rucniRaspored.plan.error.range',
  'rucniRaspored.plan.error.tooLong',
  'rucniRaspored.plan.error.steps',
  'rucniRaspored.plan.error.stepType',
  'rucniRaspored.plan.error.stepCount',
  'rucniRaspored.plan.error.source',
  'rucniRaspored.plan.error.target',
  'rucniRaspored.plan.error.same',
  'rucniRaspored.plan.error.failed',
  // STORY 21.12'S ENTRY, BUILT BY 21.5: a row's job role beside its source.
  'rucniRaspored.rowLine',
  // STORY 21.26: *Timovi i raspored* (UX-DR84) — its destination, description
  // and shorter place under *Više*; the page's toolbar, outcome lines, type
  // strip, team cards, *Ljudi bez turnusa*, person picker, rotation dialog and
  // *Prvi koraci*.
  'nav.timoviIRaspored',
  'shell.description.timoviIRaspored',
  'shell.place.timoviIRaspored',
  'postaviRaspored.loading',
  'postaviRaspored.failed',
  'postaviRaspored.retry',
  'postaviRaspored.types.heading',
  'postaviRaspored.types.add',
  'postaviRaspored.types.empty',
  'postaviRaspored.types.notWorking',
  'postaviRaspored.types.noTimes',
  'postaviRaspored.types.chip',
  'postaviRaspored.types.unknown',
  'postaviRaspored.teams.heading',
  'postaviRaspored.teams.add',
  'postaviRaspored.teams.empty',
  'postaviRaspored.team.members',
  'postaviRaspored.team.noMembers',
  'postaviRaspored.team.addMember',
  'postaviRaspored.team.addMemberNamed',
  'postaviRaspored.team.remove',
  'postaviRaspored.team.joins',
  'postaviRaspored.team.leaves',
  'postaviRaspored.team.rotation',
  'postaviRaspored.team.rotationLabel',
  'postaviRaspored.team.rotationFrom',
  'postaviRaspored.team.rotationToday',
  'postaviRaspored.team.noRotation',
  'postaviRaspored.team.editRotation',
  'postaviRaspored.team.editRotationNamed',
  'postaviRaspored.team.holidaysOn',
  'postaviRaspored.team.holidaysOff',
  'postaviRaspored.team.minimumOwn',
  'postaviRaspored.team.minimumOrganization',
  'postaviRaspored.team.minimumNone',
  'postaviRaspored.team.edit',
  'postaviRaspored.team.editNamed',
  'postaviRaspored.people.heading',
  'postaviRaspored.people.lede',
  'postaviRaspored.people.empty',
  'postaviRaspored.people.noRole',
  'postaviRaspored.people.schedule',
  'postaviRaspored.people.scheduleNamed',
  'postaviRaspored.people.set',
  'postaviRaspored.people.roleNamed',
  'postaviRaspored.people.roleNone',
  'postaviRaspored.people.roleSaved',
  // STORY 21.13: a person's *Zamjena* on *Timovi i raspored*.
  'postaviRaspored.people.floater',
  'postaviRaspored.people.floaterNamed',
  'postaviRaspored.people.floaterOn',
  'postaviRaspored.people.floaterNamedOn',
  'postaviRaspored.people.scheduled',
  'postaviRaspored.pick.teamTitle',
  'postaviRaspored.pick.teamLede',
  'postaviRaspored.pick.scheduleTitle',
  'postaviRaspored.pick.scheduleLede',
  'postaviRaspored.pick.label',
  'postaviRaspored.pick.choose',
  'postaviRaspored.pick.currentTeam',
  'postaviRaspored.pick.none',
  'postaviRaspored.pick.newPerson',
  'postaviRaspored.pick.next',
  'postaviRaspored.pick.cancel',
  'postaviRaspored.pick.close',
  'postaviRaspored.pick.unpicked',
  'postaviRaspored.host.scheduled',
  'postaviRaspored.host.openMember',
  'postaviRaspored.host.unavailable',
  'postaviRaspored.host.saved',
  'postaviRaspored.host.someone',
  'postaviRaspored.rotationDialog.title',
  'postaviRaspored.rotationDialog.lede',
  'postaviRaspored.rotationDialog.close',
  'postaviRaspored.firstRun.heading',
  'postaviRaspored.firstRun.lede',
  'postaviRaspored.firstRun.listLabel',
  'postaviRaspored.firstRun.stepTitle',
  'postaviRaspored.firstRun.done',
  'postaviRaspored.firstRun.waiting',
  'postaviRaspored.firstRun.types.title',
  'postaviRaspored.firstRun.types.hint',
  'postaviRaspored.firstRun.types.action',
  'postaviRaspored.firstRun.team.title',
  'postaviRaspored.firstRun.team.hint',
  'postaviRaspored.firstRun.team.action',
  'postaviRaspored.firstRun.people.title',
  'postaviRaspored.firstRun.people.hint',
  'postaviRaspored.firstRun.people.action',
  'postaviRaspored.firstRun.rotation.title',
  'postaviRaspored.firstRun.rotation.hint',
  'postaviRaspored.firstRun.rotation.action',
];

/** Everything the resource file is permitted to hold, together. */
const SANCTIONED_KEYS = [...SANCTIONED_PLURAL_KEYS, ...SANCTIONED_SCREEN_KEYS];

/**
 * Vocabulary the application has not earned the right to say, as STEMS.
 *
 * ONE ENTRY SINCE STORY 9.1: `konflik`, so no Croatian screen says *konflikt*.
 * Going on leave is not a conflict, and leave requests wait in the same queue,
 * so the queue is *Za odluku* and every item in it is something that waits for
 * a decision (the change proposal's §5.5 vocabulary). "Conflict" stays the
 * domain term in code, docs and the glossary; only the messages are swept.
 * The stem is `konflik` rather than `konflikt` because the genitive plural,
 * `konflikata`, does not contain `konflikt`, and the ban is on every ending.
 *
 * HISTORY. The list started at seven — `danas,
 * kalendar, godišnji, raspored, ljudi, postavke` plus `odjav` — and every story
 * that authored one of them moved it out into a COUNT in
 * `test/localization-applied.test.ts`, which is the stronger of the two claims:
 * absence says nothing may say the word, a count says `hr.json` is the only
 * thing that may. The navigation chrome authored the last one, and the ledger
 * stood empty until story 9.1 reserved a word nothing may say at all.
 *
 * The mechanism stayed while the ledger was empty. This is
 * the ONLY sweep in this file that reads message VALUES for unearned vocabulary
 * — the key-set comparison reads keys, and an equality check on three known keys
 * reads three known keys — so removing it would have left nothing scanning what
 * the strings SAY.
 *
 * THE NON-VACUITY GUARD sits on the DETECTOR, not the list: the self-test
 * below proves the predicate still finds a stem when handed one, on both
 * polarities, against a list passed in — so the sweep is demonstrably capable
 * of failing whatever the ledger holds.
 *
 * A stem rather than a word because Croatian inflects: `Odjava` is the noun and
 * `Odjavi se` is what a button says, and only one of the two contains the other.
 * Matching the stem catches both, and every form a later story might reach for.
 */
const RESERVED_STEMS: readonly string[] = ['konflik'];

/**
 * The team screens' namespace (story 1.7a). It said the Team as `Smjena` until
 * STORY 21.22 (E-6, the founder's decision of 2026-11-25): a team is *Tim* /
 * *Timovi* since, so this namespace, like every other, never says `smjen`.
 * The key names (`smjene.*`) and the route (`/smjene`) are identifiers and stay.
 */
const TEAM_NAMESPACE = 'smjene.';

/**
 * The ONLY namespace whose messages may say the SHIFT TYPE (story 2.2b) — and
 * there `smjen` is admitted only inside the term itself, `tip… smjen…`
 * (`Tip smjene`, `tipova smjena`), never on its own, which would be the Team.
 */
const SHIFT_TYPE_NAMESPACE = 'rotation.shiftTypes.';

/**
 * The rotation builder's namespace (story 2.3b). It binds teams to steps, and
 * since STORY 21.22 says each as *tim*, so it never says `smjen` (but for
 * {@link ROTATION_OVERRIDE_TAKEN_KEY}, a rostered shift), and `tip… smjen…`
 * is refused: the builder shows each step's type by its name.
 */
const ROTATION_BUILDER_NAMESPACE = 'rotation.builder.';

/**
 * The override review's one refusal that names a rostered SHIFT (story 3.5c):
 * "Ta osoba već je u promjeni za ovu smjenu." ONE KEY: `smjen` is the shift
 * there, as on the resolution screen, and `tip… smjen…` is refused.
 */
const ROTATION_OVERRIDE_TAKEN_KEY = 'rotation.builder.overrides.refused.taken';

/**
 * The calendar's namespace (story 3.1). Its columns are teams, said as *tim*
 * since STORY 21.22 (a key that names a team never says `smjen`, see
 * {@link teamLabelled}); `smjen` there is a rostered or offered SHIFT (the
 * swap, a collision), and `tip… smjen…` is refused: a cell shows its shift
 * type by name.
 */
const CALENDAR_NAMESPACE = 'kalendar.';

/**
 * The hours' namespace (story 4.1b). *Sati* counts the SHIFTS a member works,
 * so `smjen` names a worked shift there — `15 smjena`, as the epic's "5 day
 * shifts, 60 hours" reads — and `tip… smjen…` is refused: an hour is never
 * counted by shift type, and nothing there names one.
 */
const HOURS_NAMESPACE = 'sati.';

/**
 * *Danas*'s namespace (story 6.1a). It states the viewer's own next SHIFT —
 * `Sljedeća smjena`, the epic's own words — so `smjen` names a worked shift
 * there, as on *Sati*; that the viewer is on no team it says as *tim* since
 * STORY 21.22; and `tip… smjen…` is refused: a shift type is shown by its name.
 */
const DANAS_NAMESPACE = 'danas.';

/**
 * The resolution screen's namespace (story 5.4b). It decides what holds for
 * ONE rostered shift — `odluči što vrijedi za ovu smjenu`, the mockup's own
 * words — so `smjen` names that shift there, as on *Sati*, and `tip… smjen…`
 * is refused: the shift type is shown by its name.
 */
const RESOLUTION_NAMESPACE = 'zaOdluku.resolution.';

/**
 * STORY 21.4: *Ručni raspored* (`rucniRaspored.*`) plans worked shifts per
 * person, so `smjen` is that shift there (`odaberi smjenu`, `dvije smjene u
 * isto vrijeme`), as on *Sati*; a team is *tim* (story 21.22), and the Shift
 * Type's term is refused: a cell shows its type by name or letter.
 */
const MANUAL_SCHEDULE_NAMESPACE = 'rucniRaspored.';

/**
 * The leave card's replacement guard (story 5.4e), ONE KEY and no namespace:
 * it names the rostered shift a replacement stays on — `ostaje na smjeni
 * {team}`, the spec's own words — so `smjen` names that shift there, as on
 * the resolution screen, and `tip… smjen…` is refused. Every other
 * `ljudi.leaveRecord` message still may not say `smjen` at all.
 */
const LEAVE_REPLACEMENT_KEY = 'ljudi.leaveRecord.replacementStays';

/**
 * STORY 21.14: *Pokrij cijelo odsustvo* (`zaOdluku.cover.*`), the queue's line
 * once a whole leave is covered, and the leave guard's line for a cover's
 * assignment that stays: each names the worked shifts a floater takes or
 * keeps, so `smjen` is that shift there, as on the resolution screen, and
 * `tip… smjen…` is refused.
 */
const LEAVE_COVER_NAMESPACE = 'zaOdluku.cover.';
const LEAVE_COVER_KEYS: readonly string[] = ['zaOdluku.savedCover', 'ljudi.leaveRecord.coverStays'];

/**
 * The deactivation's consequence in numbers (story 7.13c), ONE KEY: "… a u
 * listopadu je to 7 smjena." — the spec's own words, where `smjen` counts the
 * member's duties left in the month (story 6.2's touching shifts count once),
 * never a shift type. `tip…
 * smjen…` is still refused there, and every other `ljudi.status` message still
 * may not say `smjen` at all.
 */
const DEACTIVATION_CONSEQUENCE_KEY = 'ljudi.status.deactivateConsequence';

/**
 * The day detail's override copy (story 3.5b), inside the calendar's
 * namespace: the admin changes a team's SHIFT TYPE there, so it says the term
 * — `Tip smjene` is the form's field — and, as in
 * {@link SHIFT_TYPE_NAMESPACE}, says `smjen` only inside it. The team is named
 * by its own name through `{team}`, never by the word.
 */
const CALENDAR_OVERRIDE_NAMESPACE = 'kalendar.detail.override.';

/**
 * Story 7.9's two day-detail lines that name the Shift Type by its term, on
 * {@link CALENDAR_OVERRIDE_NAMESPACE}'s terms: *Izmjene*'s sentence for a day
 * with no change of type or roster, and *Što se mijenja*'s type from and to.
 * `smjen` only inside the term `tip… smjen…`.
 */
const CALENDAR_TYPE_TERM_KEYS: readonly string[] = ['kalendar.detail.changes.empty', 'kalendar.detail.preview.type'];

/**
 * The *Više* sheet's line under Postavke rotacije (story 7.3, frame B): the
 * rotation settings start with the Shift Types, so it says the term, on
 * {@link CALENDAR_OVERRIDE_NAMESPACE}'s terms (`smjen` only inside it).
 */
const ROTATION_DESCRIPTION_KEY = 'shell.description.postavkeRotacije';

/**
 * A *Za odluku* item's kind (story 9.5), ONE KEY and no namespace: a
 * collision is *Odsutnost u smjeni*, the resolution screen's own heading, so
 * `smjen` names the rostered shift there as it does on that screen, and
 * `tip… smjen…` is refused.
 */
const QUEUE_COLLISION_KIND_KEY = 'zaOdluku.kind.collision';

/**
 * The member page's erasure copy (retro 8–9, C4), FIVE KEYS: the dialog
 * names what it erases as {@link QUEUE_COLLISION_KIND_KEY} names it —
 * *odsutnost u smjeni* — rather than as a vague *stavka*, now that *Za
 * odluku* also lists leave requests. `smjen` names the rostered shift there,
 * and `tip… smjen…` is refused.
 */
const MEMBER_ERASURE_COLLISION_KEYS: readonly string[] = [
  'ljudi.erasures.title',
  'ljudi.erasures.lede',
  'ljudi.erasures.kept',
  'ljudi.erasures.changed',
  'ljudi.erasures.removed',
];

/**
 * Story 11.1, *Najmanje ljudi u smjeni* on *Organizacija*: the epic's own
 * label (FR-70). `smjen` names a team's rostered shift there, as
 * {@link QUEUE_COLLISION_KIND_KEY}'s *odsutnost u smjeni* does, and
 * `tip… smjen…` is refused. FIVE KEYS: the card's heading (the dialog's title
 * and the field's label too), its `Uredi`'s name, the hint and the two saved
 * lines.
 */
const MINIMUM_MEMBERS_KEYS: readonly string[] = [
  'organization.minimumMembers',
  'organization.editMinimumMembers',
  'organization.minimumMembersHint',
  'organization.minimumMembersStatusSet',
  'organization.minimumMembersStatusNotSet',
];

/**
 * Story 11.2, the short-staffed block: `smjen` names a team's rostered shift
 * there, as {@link MINIMUM_MEMBERS_KEYS}' label does, and `tip… smjen…` is
 * refused. TWO KEYS: the block's heading (*Premalo ljudi u smjeni*) and its
 * neutral line when it cannot be checked (*Popunjenost smjena sada ne mogu
 * provjeriti.*). The rest of `popunjenost.*` names no team.
 */
const SHORT_STAFFED_KEYS: readonly string[] = ['popunjenost.heading', 'popunjenost.unknown'];

/**
 * Stories 12.3b and 12.4b, the swap notifications: `smjen` names the swapped
 * shift (a team's rostered shift, *zamjena smjene {date}*), as on *Danas*'s *Zamjene* card, and `tip… smjen…` is refused. ELEVEN
 * KEYS, the bodies (since the epic 12 retro, R6, the five two-way variants
 * too); the subjects name no shift.
 */
const SWAP_NOTIFICATION_KEYS: readonly string[] = [
  'obavijesti.swapRequestProposed.body',
  'obavijesti.swapRequestAccepted.body',
  'obavijesti.swapRequestDeclined.body',
  'obavijesti.swapRequestWaiting.body',
  'obavijesti.swapRequestApproved.body',
  'obavijesti.swapRequestRejected.body',
  'obavijesti.swapRequestProposedWithReturn.body',
  'obavijesti.swapRequestAcceptedWithReturn.body',
  'obavijesti.swapRequestDeclinedWithReturn.body',
  'obavijesti.swapRequestApprovedWithReturn.body',
  'obavijesti.swapRequestRejectedWithReturn.body',
];

/**
 * Story 13.5, the half day: `smjen` names the member's working shift that
 * date — *Prvi dio smjene*, *Drugi dio smjene*, as the PO worded them on
 * 2026-11-12 — never the Team, and `tip… smjen…` is refused. THIRTY-NINE KEYS: the
 * switch's hint, the half group's label, its two cards, the two reasons a
 * half day is not sent, and a half day's cost in a list, each half; story
 * 13.5b adds a request's range, each half, and the member's own two reasons.
 * Story 13.7 adds five: the review's line that a requested half's date
 * holds no working shift any more (*radnu smjenu*, the member's shift that
 * date), and *Danas*'s half-day line, with and without its cost, and its
 * two lower-case halves (`prvi dio smjene`, `drugi dio smjene`). Story
 * 13.7b adds twenty-two: the half-day variants of the six leave
 * notifications, each half, subject and body (*(prvi dio smjene)* after the
 * range); a new request's two subjects name no range and no half.
 */
const HALF_DAY_KEYS: readonly string[] = [
  'ljudi.leaveRecord.halfDayHint',
  'ljudi.leaveRecord.half',
  'ljudi.leaveRecord.halfFirst',
  'ljudi.leaveRecord.halfSecond',
  'ljudi.leaveRecord.halfUnchosen',
  'ljudi.leaveRecord.halfRefused',
  'ljudi.leaveRecord.costHalfFirst',
  'ljudi.leaveRecord.costHalfSecond',
  'ljudi.leaveRecord.rangeHalfFirst',
  'ljudi.leaveRecord.rangeHalfSecond',
  'godisnji.request.halfUnchosen',
  'godisnji.request.halfRefused',
  'godisnji.request.halfNoShift',
  'danas.today.halfLeave',
  'danas.today.halfLeaveCost',
  'danas.today.halfFirst',
  'danas.today.halfSecond',
  'obavijesti.leaveRequestApprovedHalfFirst.subject',
  'obavijesti.leaveRequestApprovedHalfFirst.body',
  'obavijesti.leaveRequestApprovedHalfSecond.subject',
  'obavijesti.leaveRequestApprovedHalfSecond.body',
  'obavijesti.leaveRequestRejectedHalfFirst.subject',
  'obavijesti.leaveRequestRejectedHalfFirst.body',
  'obavijesti.leaveRequestRejectedHalfSecond.subject',
  'obavijesti.leaveRequestRejectedHalfSecond.body',
  'obavijesti.leaveRecordedHalfFirst.subject',
  'obavijesti.leaveRecordedHalfFirst.body',
  'obavijesti.leaveRecordedHalfSecond.subject',
  'obavijesti.leaveRecordedHalfSecond.body',
  'obavijesti.leaveRecordChangedHalfFirst.subject',
  'obavijesti.leaveRecordChangedHalfFirst.body',
  'obavijesti.leaveRecordChangedHalfSecond.subject',
  'obavijesti.leaveRecordChangedHalfSecond.body',
  'obavijesti.leaveRecordRemovedHalfFirst.subject',
  'obavijesti.leaveRecordRemovedHalfFirst.body',
  'obavijesti.leaveRecordRemovedHalfSecond.subject',
  'obavijesti.leaveRecordRemovedHalfSecond.body',
  'obavijesti.leaveRequestCreatedHalfFirst.body',
  'obavijesti.leaveRequestCreatedHalfSecond.body',
];

/**
 * Story 12.4, an admin decides a swap: `smjen` names the swapped shift (a
 * team's rostered shift, *Zamjena smjene*), as on *Danas*'s *Zamjene* card
 * and in the swap notifications, and `tip… smjen…` is refused. SIX KEYS:
 * the queue item's kind, the decision screen's heading, the leave warning
 * (*stavlja na smjenu*), and the stale, taken and archived refusals that
 * name the swap's shifts.
 */
const SWAP_DECISION_KEYS: readonly string[] = [
  'zaOdluku.kind.swap',
  'zaOdluku.swap.heading',
  'zaOdluku.swap.onLeave',
  'zaOdluku.swap.stale',
  'zaOdluku.swap.taken',
  'zaOdluku.swap.archived',
];

/**
 * The rotation builder's override review (story 3.5c): the admin amends an
 * override's SHIFT TYPE there, so it says the term — `Tip smjene` is the
 * amend's field — and, being the builder's, the TEAM too, as `smjena` (an
 * archived `Smjena ili tip smjene`). Both words, each in its own sense: once
 * the term is taken out, what is left of `smjen` is the Team, which is
 * `rotation.builder`'s to say.
 */
const ROTATION_OVERRIDE_NAMESPACE = 'rotation.builder.overrides.';
/**
 * STORY 14.2: *Povijest promjena* names records of every kind — the Team
 * (*Tim* since story 21.22) and the Shift Type (`Tip smjene`) both — so the
 * term `tip… smjen…` is admitted there, and `smjen` nowhere else.
 */
const HISTORY_NAMESPACE = 'history.';
/**
 * STORY 19.4 (AD-24): the setup frame walks through the Team (*Timovi* since
 * story 21.22) and the Shift Type (*Tipovi smjena*) on one screen, as
 * `history` names both: the term `tip… smjen…`, and `smjen` nowhere else. The
 * calendar's empty state says where a schedule comes from, both included.
 */
const ONBOARDING_NAMESPACE = 'onboarding.';
/**
 * STORY 21.26 (UX-DR84): *Timovi i raspored* links the Team (*Tim*), the
 * Shift Type (*Tipovi smjena*) and the person on one page, and its
 * destination's description says so, on `onboarding`'s terms: the term
 * `tip… smjen…`, and `smjen` nowhere else.
 */
const SETUP_NAMESPACE = 'postaviRaspored.';
const SETUP_DESCRIPTION_KEY = 'shell.description.timoviIRaspored';
const CALENDAR_SOURCES_KEY = 'kalendar.noTeamsWhy';
/**
 * 0036: the day detail's refusal of an override whose team OR type was
 * archived meanwhile names both, as `rotation.builder.overrides.refused.archived`
 * does, so it reads under the builder's rule rather than the day detail's.
 */
const CALENDAR_OVERRIDE_ARCHIVED_KEY = 'kalendar.detail.override.refused.archived';

/**
 * `Tip smjene` in the inflections of `tip` the copy can use — tip, tipa, tipu,
 * tipom, tipovi, tipova, tipove, tipovima — and no other word starting `tip`
 * (`tipka smjene`, `tipično smjena` are not the term).
 */
const SHIFT_TYPE_TERM = /(?<![\p{L}\p{N}])tip(?:a|u|om|ovi|ova|ove|ovima)?\s+smjen\p{L}*/gu;

/**
 * STORY 21.24: the product's name, *Smjenko*, in any case form (*Smjenku*,
 * *Smjenka*). It shares the stem, so it is taken out before every check below:
 * it is a name, never the Team, a shift or the Shift Type.
 */
const PRODUCT_NAME = /smjenk\p{L}*/gu;

/**
 * STORY 21.22 (E-6): the keys whose message names a TEAM although the key
 * path does not say so. With every key whose path names one (`team`, `teams`,
 * `noTeam`, …), they are {@link teamLabelled}: since the rename they say *tim*
 * / *Timovi* and never `smjen`, wherever they sit.
 */
const TEAM_LABEL_KEYS: readonly string[] = [
  'danas.unscheduled',
  'danas.admin.status.unscheduled',
  'danas.admin.coverage.none',
  'danas.admin.week.region',
  'kalendar.mode.sve',
  'kalendar.ownNote',
  'kalendar.detail.rosterChange.refused.archived',
  'zaOdluku.swap.archived',
  'filter.replaceNote',
  'shell.description.ljudi',
];

/**
 * STORY 22.3 (UX-DR88): a personal account's own set-up words — *Moj turnus*
 * and *Danas*'s *Upiši svoj turnus*. UX-DR88 names the person's kinds of work
 * *Moje smjene*: here `smjen` is the person's own shift, as in the scopes that
 * speak of a worked shift, and the organization's term `tip smjene` is refused.
 */
const PERSONAL_SHIFT_NAMESPACES: readonly string[] = ['mojTurnus.', 'onboarding.personal.'];

/**
 * The team-only namespaces: every message there names teams, never a shift.
 * Until STORY 21.22 they said the Team as `smjena`; since, none says `smjen`.
 */
const TEAM_ONLY_NAMESPACES: readonly string[] = [
  TEAM_NAMESPACE,
  'filter.',
  'ljudi.directory.',
  'godisnji.overview.',
  'print.',
];

/** Whether a message names a team (story 21.22): by its key path, its namespace, or the list. */
function teamLabelled(key: string): boolean {
  return (
    /team/i.test(key) ||
    TEAM_LABEL_KEYS.includes(key) ||
    TEAM_ONLY_NAMESPACES.some((namespace) => key.startsWith(namespace)) ||
    (key.startsWith(ROTATION_BUILDER_NAMESPACE) && key !== ROTATION_OVERRIDE_TAKEN_KEY)
  );
}

/**
 * Whether a message says `smjen` where it may not. SINCE STORY 21.22 `smjen`
 * never names the Team (*Tim*, *Timovi*): a message that names a team
 * ({@link teamLabelled}) never says it outside the Shift Type's term, and
 * anywhere else it names a worked or rostered SHIFT, only in the scopes that
 * speak of one. The Shift Type's term `tip… smjen…` is admitted only in the
 * scopes that name the Shift Type. The product's name is taken out first.
 * Keyed so the sweep and its self-test run the same predicate.
 */
function teamTermOutOfTurn(key: string, message: string): boolean {
  const lowered = message.toLowerCase().replace(PRODUCT_NAME, '');
  const withoutTerm = lowered.replace(SHIFT_TYPE_TERM, '');

  // STORY 22.3: a personal account's own shifts (*Moje smjene*), never `tip smjene`.
  if (PERSONAL_SHIFT_NAMESPACES.some((namespace) => key.startsWith(namespace))) return /\btip\w*\s+smjen/.test(lowered);

  // The Shift Type's scopes: `smjen` only inside the term.
  if (
    key.startsWith(SHIFT_TYPE_NAMESPACE) ||
    key.startsWith(CALENDAR_OVERRIDE_NAMESPACE) ||
    (key.startsWith(ROTATION_OVERRIDE_NAMESPACE) && key !== ROTATION_OVERRIDE_TAKEN_KEY) ||
    key.startsWith(HISTORY_NAMESPACE) ||
    key.startsWith(ONBOARDING_NAMESPACE) ||
    key.startsWith(SETUP_NAMESPACE) ||
    key === SETUP_DESCRIPTION_KEY ||
    CALENDAR_TYPE_TERM_KEYS.includes(key) ||
    key === ROTATION_DESCRIPTION_KEY ||
    key === CALENDAR_SOURCES_KEY ||
    key === CALENDAR_OVERRIDE_ARCHIVED_KEY
  ) {
    return withoutTerm.includes('smjen');
  }

  // A team is never `smjen` (story 21.22), nor is the Shift Type said here.
  if (teamLabelled(key)) return lowered.includes('smjen');

  // The scopes that speak of a worked or rostered shift: `smjen` is that
  // shift, and the Shift Type's term is refused.
  if (
    key.startsWith(CALENDAR_NAMESPACE) ||
    key.startsWith(HOURS_NAMESPACE) ||
    key.startsWith(DANAS_NAMESPACE) ||
    key.startsWith(RESOLUTION_NAMESPACE) ||
    key.startsWith(LEAVE_COVER_NAMESPACE) ||
    LEAVE_COVER_KEYS.includes(key) ||
    key.startsWith(MANUAL_SCHEDULE_NAMESPACE) ||
    key === LEAVE_REPLACEMENT_KEY ||
    key === DEACTIVATION_CONSEQUENCE_KEY ||
    key === QUEUE_COLLISION_KIND_KEY ||
    key === ROTATION_OVERRIDE_TAKEN_KEY ||
    MEMBER_ERASURE_COLLISION_KEYS.includes(key) ||
    MINIMUM_MEMBERS_KEYS.includes(key) ||
    SHORT_STAFFED_KEYS.includes(key) ||
    SWAP_NOTIFICATION_KEYS.includes(key) ||
    SWAP_DECISION_KEYS.includes(key) ||
    HALF_DAY_KEYS.includes(key)
  ) {
    return /\btip\w*\s+smjen/.test(lowered);
  }

  return lowered.includes('smjen');
}

/** The reserved stem a message carries, or `null`. Lowercased, so an inflected
 *  or capitalized form cannot slip past. The list is a PARAMETER so the sweep
 *  and its self-test run the same predicate — one against what ships, one
 *  against a ledger with an entry in it — and deleting either cannot leave the
 *  other looking green. */
function reservedStemIn(message: string, stems: readonly string[] = RESERVED_STEMS): string | null {
  const lowered = message.toLowerCase();

  return stems.find((stem) => lowered.includes(stem)) ?? null;
}

/** The file's text, read once per run; parsed afresh on each call so no test can mutate another's copy. */
let resourceText: string | null = null;

function resource(): Record<string, unknown> {
  resourceText ??= readFileSync(RESOURCE, 'utf8');
  return JSON.parse(resourceText) as Record<string, unknown>;
}


/** One message by its dotted key path. */
function messageAt(key: string): unknown {
  return key
    .split('.')
    .reduce<unknown>((node, part) => (node as Record<string, unknown>)?.[part], resource());
}

/** Every message, however deeply nested (the shared flattener). */
function messages(): string[] {
  return leafMessages(resource());
}

describe('the resource file holds only what this story sanctions', () => {
  it('parses as an object with keys, so every sweep below means something', () => {
    // Vacuous-pass guard: an empty or restructured file would satisfy every
    // "does not contain" assertion while proving nothing.
    expect(Object.keys(resource()).length).toBeGreaterThan(0);
    expect(messages().length).toBeGreaterThan(0);
  });

  it('holds exactly the sanctioned keys and nothing else', () => {
    // The frozen boundary: 1.1d owns every screen literal so it can review them
    // in one place. A key added outside that review bypasses it.
    expect([...leafKeys(resource())].sort()).toEqual([...SANCTIONED_KEYS].sort());
  });

  it('keeps the two lists disjoint, so neither sweep can go vacuous', () => {
    // A key listed twice would shrink the key-set assertion above without
    // shrinking the file, and a plural key copied into the screen list would
    // escape the three-form check below.
    expect(new Set(SANCTIONED_KEYS).size).toBe(SANCTIONED_KEYS.length);
    expect(SANCTIONED_PLURAL_KEYS.length).toBeGreaterThan(0);
    expect(SANCTIONED_SCREEN_KEYS.length).toBeGreaterThan(0);
  });

  it.each(SANCTIONED_SCREEN_KEYS)('declares %s as a plain string, not an ICU argument', (key) => {
    // The other half of the partition. A screen string that quietly grew a
    // `{count, plural, …}` body would need the three-form check the block below
    // runs only over the plural list, so this is what notices it happening.
    const message = String(messageAt(key));

    expect(message.length).toBeGreaterThan(0);
    // Every ICU argument type, not only `plural` — `select` and
    // `selectordinal` are the same shape of smuggled argument and the bare
    // substring check would miss either.
    expect(
      message,
      `${key} carries an ICU argument and belongs in the plural list`,
    ).not.toMatch(/\{[^,}]+,\s*(plural|select|selectordinal)\s*,/);
  });

  it.each(SANCTIONED_PLURAL_KEYS)('declares %s as an ICU plural with all three Croatian forms', (key) => {
    const message = messageAt(key);

    expect(typeof message).toBe('string');
    // one/few/other, and `other` is not optional: Croatian needs all three, and
    // a message missing one silently renders the wrong noun (L7).
    for (const category of ['one', 'few', 'other']) {
      expect(String(message), `${key} declares no ${category} form`).toContain(`${category} {`);
    }
    expect(String(message)).toContain('plural');
  });
});

describe('the messages obey the voice rules that bind every string', () => {
  it('uses no exclamation mark anywhere', () => {
    // UX-DR34: no exclamation marks, no encouragement, no personality where a
    // fact will do. Cheap to assert now, and the assertion is what makes it
    // true of the hundred strings 1.1d and Epic 3 add.
    for (const message of messages()) {
      expect(message, `${message} carries an exclamation mark`).not.toContain('!');
    }
  });

  it('never says smjena for a shift type', () => {
    // UX-DR36 and the terminology contract: `Smjena` is the Team, `Tip smjene`
    // is the Shift Type, and using the former for the latter is a contract
    // violation however natural it reads.
    //
    // NARROWED BY STORY 1.7a, not relaxed. The team screens are the first to
    // say `smjena`, and they say it under the `smjene` namespace and nowhere
    // else: every message OUTSIDE it still may not mention a team at all, and
    // no message INSIDE it may say `tip smjen` — the Shift Type is still a
    // later epic's word, and the team screens are where it would creep in.
    //
    // AMENDED BY STORY 2.2b, and still narrow: the Shift Type arrives, under
    // `rotation.shiftTypes` ONLY, and there `smjen` may appear only inside the
    // term `tip… smjen…` — a bare `smjena` there would be the Team again.
    //
    // AMENDED BY STORY 2.3b: `rotation.builder` binds teams to steps, so it
    // says the Team as `smjene` does — and, as `smjene` does, never the Shift
    // Type.
    //
    // AMENDED BY STORY 3.1: `kalendar` has a column per team, and says the
    // Team the same way, never the Shift Type.
    //
    // AMENDED BY STORY 3.5b, and narrow: `kalendar.detail.override` changes a
    // team's Shift Type, so there — and only there in `kalendar` — the term
    // `tip… smjen…` is admitted, and `smjen` only inside it.
    //
    // AMENDED BY STORY 3.5c: `rotation.builder.overrides` amends an
    // override's Shift Type and names the Team, so there both are admitted:
    // the term `tip… smjen…`, and `smjen` otherwise only as the Team's noun.
    //
    // AMENDED BY STORY 7.15: `godisnji.overview` names each member's Team
    // today, as the directory does, and never the Shift Type.
    //
    // AMENDED BY 0036, for one key: the day detail's archived refusal names
    // the Team or the Shift Type, under the builder's overrides rule.
    //
    // AMENDED BY STORY 14.2: `history` names both, under the same rule.
    //
    // AMENDED BY STORY 16.1: `print` names the Team, as `kalendar` does.
    //
    // REWRITTEN BY STORY 21.22 (E-6): the Team is *Tim* / *Timovi*, so no
    // message says `smjen` for a team any more, in any namespace; `smjen` is
    // a worked or rostered shift where a scope speaks of one, and the term
    // `tip… smjen…` the Shift Type where a scope names it. The product's
    // name, *Smjenko* (story 21.24), shares the stem and is taken out first.
    const found = leafKeys(resource())
      .map((key) => ({ key, message: String(messageAt(key)) }))
      .filter(({ key, message }) => teamTermOutOfTurn(key, message));

    expect(leafKeys(resource()).filter((key) => key.startsWith(TEAM_NAMESPACE)).length).toBeGreaterThan(0);
    expect(
      leafKeys(resource()).filter((key) => key.startsWith(SHIFT_TYPE_NAMESPACE)).length,
    ).toBeGreaterThan(0);
    expect(
      leafKeys(resource()).filter((key) => key.startsWith(ROTATION_BUILDER_NAMESPACE)).length,
    ).toBeGreaterThan(0);
    expect(found, 'a message says smjen out of turn').toEqual([]);
  });

  it('uses an en dash rather than a hyphen for any range', () => {
    // UX-DR34: `19:00–07:00` with U+2013, never a hyphen. No message carries a
    // range today; this is what keeps the first one that does honest.
    for (const message of messages()) {
      expect(message, `${message} appears to use a hyphen as a range separator`).not.toMatch(
        /\d\s*-\s*\d/,
      );
    }
  });

  it('carries no reserved vocabulary', () => {
    // The only sweep in this file that reads what the messages SAY rather than
    // what they are called. Since story 9.1 it refuses `konflik` in any case or
    // ending; the test below proves the predicate would find a stem at all.
    const found = messages()
      .map((message) => ({ message, stem: reservedStemIn(message) }))
      .filter((entry) => entry.stem !== null);

    expect(messages().length, 'no messages to sweep at all').toBeGreaterThan(0);
    expect(found, `a message carries a reserved stem: ${JSON.stringify(found)}`).toEqual([]);
  });

  it('would notice a reserved stem in either Croatian form, ledger or no ledger', () => {
    // THE NON-VACUITY GUARD, moved off the list and onto the predicate — see the
    // block comment where `RESERVED_STEMS` is declared. The version this
    // replaces asserted `RESERVED_STEMS.length > 0`, which was right while the
    // ledger had entries and is simply false now; the version before THAT built
    // its own literals and called `toLowerCase` on them, so it asserted only
    // that JavaScript lowercases strings.
    //
    // Both polarities, and both forms. `Odjavi se` is the one a whole-word ban on
    // the noun could not see, which is why the ledger held stems.
    expect(reservedStemIn('Odjava', ['odjav'])).toBe('odjav');
    expect(reservedStemIn('Odjavi se', ['odjav'])).toBe('odjav');
    expect(reservedStemIn('ODJAVA', ['odjav'])).toBe('odjav');
    expect(reservedStemIn('Prijava', ['odjav'])).toBeNull();
    expect(reservedStemIn('Kratica organizacije', ['odjav'])).toBeNull();
    // Story 9.1's stem, through the REAL ledger: every ending, the genitive
    // plural included, and the word *Za odluku* uses instead passes.
    expect(reservedStemIn('Konflikt')).toBe('konflik');
    expect(reservedStemIn('2 neriješena konflikta')).toBe('konflik');
    expect(reservedStemIn('Uklonjeno 5 konflikata.')).toBe('konflik');
    expect(reservedStemIn('3 čekaju odluku')).toBeNull();
    // And through the REAL ledger on the real file, so the sweep above is proved
    // against the messages it actually reads rather than only against strings
    // written here.
    expect(messages().map((message) => reservedStemIn(message)).filter((stem) => stem !== null)).toEqual(
      [],
    );
  });

  it('says the imperative for an action, the exit being the one named exception', () => {
    // Every action in this application is second person singular imperative —
    // `Spremi`, `Odustani`, `Odaberi sliku` — because destination labels are
    // nouns that NAME PLACES and an action is something a person does.
    //
    // THE EXIT IS THE ONE EXCEPTION, by human decision of 2026-09-25: it sits
    // at the foot of the navigation beside an icon, reads as the last entry of
    // that list, and says the noun `Odjava` the way its neighbours say
    // `Danas` and `Ljudi`. Pinned with `toBe` so the exception stays exactly
    // one string wide; every other action below still has to be a verb.
    expect(String(messageAt('shell.signOut'))).toBe('Odjava');
    // The imperative neighbours it stands with, read off the file rather than
    // assumed: if any of them ever becomes a noun this stops being a rule the
    // exit is following and becomes an exception nobody decided on.
    expect(messageAt('organization.save')).toBe('Spremi');
    expect(messageAt('organization.cancel')).toBe('Odustani');
    // STORY 1.5b's two, and they are here rather than trusted because they are
    // a SECOND authoring of the same two words: two keys for one action is
    // exactly where one of them drifts into a noun while the other stays a
    // verb, and nothing but this line would notice.
    expect(messageAt('ljudi.form.save')).toBe('Spremi');
    expect(messageAt('ljudi.form.cancel')).toBe('Odustani');
    // The three imperatives the member forms add. `Dodaj`, `Uredi` and `Vrati`
    // are all second person singular, which is what every action in this
    // interface is — and the row action is the one that would most naturally
    // have been written as the noun `Uređivanje`, which is the screen's
    // heading and not its control.
    expect(messageAt('ljudi.form.add')).toBe('Dodaj osobu');
    expect(messageAt('ljudi.form.edit')).toBe('Uredi osobu {name}');
    expect(messageAt('ljudi.form.back')).toBe('Vrati se na popis');
    // THE RESET'S FOUR ACTION LABELS, pinned here for the reason `Spremi` and
    // `Odustani` are: they are a THIRD authoring of the same imperative voice,
    // and the offer is the one that would most naturally have been written as
    // the noun `Dodjela nove lozinke` — a heading, not a control. `Dodijeli`,
    // `Potvrdi`, `Odustani` and `Sakrij` are all second person singular.
    expect(messageAt('ljudi.form.reset')).toBe('Dodijeli novu lozinku osobi {name}');
    expect(messageAt('ljudi.form.resetConfirm')).toBe('Potvrdi novu lozinku za osobu {name}');
    expect(messageAt('ljudi.form.resetCancel')).toBe('Odustani od nove lozinke');
    expect(messageAt('ljudi.form.resetDismiss')).toBe('Sakrij lozinku');
    // STORY 1.6's FOUR ACTION LABELS, a FOURTH authoring of the same voice. The
    // offer is the one that would most naturally have been the noun
    // `Deaktivacija` — a status, not a control. `Deaktiviraj`, `aktiviraj`,
    // `Potvrdi` and `Odustani` are all second person singular.
    expect(messageAt('ljudi.status.deactivate')).toBe('Deaktiviraj osobu {name}');
    expect(messageAt('ljudi.status.reactivate')).toBe('Ponovno aktiviraj osobu {name}');
    expect(messageAt('ljudi.status.deactivateConfirm')).toBe('Potvrdi deaktivaciju osobe {name}');
    expect(messageAt('ljudi.status.cancel')).toBe('Odustani od promjene statusa');
    // THE CANCELLATION'S TWO, in the same voice: `Poništi`, not the noun
    // `Poništavanje`, is the control.
    expect(messageAt('ljudi.status.withdraw')).toBe('Poništi zakazanu promjenu za osobu {name}');
    expect(messageAt('ljudi.status.withdrawConfirm')).toBe(
      'Potvrdi poništavanje promjene za osobu {name}',
    );
    // STORY 1.7a's SEVEN, a fifth authoring of the same voice. The archive offer
    // is the one that would most naturally have been the noun `Arhiviranje` —
    // the prompt's subject, not a control.
    expect(messageAt('smjene.add')).toBe('Dodaj tim');
    expect(messageAt('smjene.edit')).toBe('Uredi tim {name}');
    // An archived team's row opens it for viewing, in the same voice.
    expect(messageAt('smjene.view')).toBe('Prikaži tim {name}');
    expect(messageAt('smjene.save')).toBe('Spremi');
    expect(messageAt('smjene.archive')).toBe('Arhiviraj tim {name}');
    expect(messageAt('smjene.archiveConfirm')).toBe('Potvrdi arhiviranje tima {name}');
    expect(messageAt('smjene.archiveCancel')).toBe('Odustani od arhiviranja');
    // STORY 1.7b's FIVE, a sixth authoring of the same voice. The move offer is
    // the one that would most naturally have been the noun `Premještaj` — the
    // prompt's subject, not a control.
    expect(messageAt('smjene.membership.move')).toBe('Promijeni tim osobe {name}');
    expect(messageAt('smjene.membership.moveConfirm')).toBe('Potvrdi promjenu tima osobe {name}');
    expect(messageAt('smjene.membership.withdraw')).toBe(
      'Poništi zakazanu promjenu tima za osobu {name}',
    );
    expect(messageAt('smjene.membership.withdrawConfirm')).toBe(
      'Potvrdi poništavanje promjene tima za osobu {name}',
    );
    expect(messageAt('smjene.membership.cancel')).toBe('Odustani od promjene tima');
    // STORY 2.1b's SIX, a seventh authoring of the same voice. The removal
    // offer is the one that would most naturally have been the noun
    // `Uklanjanje` — the prompt's subject, not a control.
    expect(messageAt('organization.hourBands.add')).toBe('Dodaj pojas');
    expect(messageAt('organization.hourBands.edit')).toBe('Uredi pojas {name}');
    expect(messageAt('organization.hourBands.save')).toBe('Spremi');
    expect(messageAt('organization.hourBands.remove')).toBe('Ukloni pojas {name}');
    expect(messageAt('organization.hourBands.removeConfirm')).toBe('Potvrdi uklanjanje pojasa {name}');
    expect(messageAt('organization.hourBands.removeCancel')).toBe('Odustani od uklanjanja');
    // STORY 2.3b's FOUR, an eighth authoring of the same voice. The save is
    // the one that would most naturally have been the noun `Spremanje
    // rotacije` — a status, not a control; the drag handle the noun
    // `Premještanje`.
    expect(messageAt('rotation.builder.addStep')).toBe('Dodaj korak');
    expect(messageAt('rotation.builder.drag.handle')).toBe('Premjesti korak {position}');
    expect(messageAt('rotation.builder.spread')).toBe('Rasporedi ravnomjerno');
    expect(messageAt('rotation.builder.remove')).toBe('Ukloni korak {position}');
    expect(messageAt('rotation.builder.save')).toBe('Spremi rotaciju');
    // STORY 2.6's TWO, a ninth authoring: the offer is the one that would most
    // naturally have been the noun `Poništavanje` — the prompt's subject.
    expect(messageAt('rotation.builder.cancelScheduled.offer')).toBe('Poništi promjenu zakazanu od {date}');
    expect(messageAt('rotation.builder.cancelScheduled.confirm')).toBe('Potvrdi poništavanje promjene');
    // STORY 4.3's one, in the same voice: `Izvezi`, not the noun `Izvoz`,
    // which is the label the control wears while the file is built.
    expect(messageAt('sati.organization.export.action')).toBe('Izvezi u Excel');
  });
});

/**
 * STORY 19.4 (FR-97, SM-C3, DI-8, UX-DR70): a fresh organization's words are
 * the organization's own. The `onboarding` namespace and the empty states a
 * Founding Admin meets before setup is done say no fire-department term, no
 * pilot shift name (`Dan`, `Noć`, `Slobodno` as words), no count of four teams
 * and no 12 hours. `Dan od 24 sata` (the hour bands' day) and `Dan {day}` are
 * not shift names, so they are not hits.
 */
const FRESH_ORGANIZATION_KEYS: readonly string[] = [
  'danas.admin.coverage.noTeam',
  'danas.admin.coverage.noTeamNext',
  'kalendar.noTeams',
  'kalendar.noTeamsWhy',
  'ljudi.alone',
  'organization.hourBands.empty',
  'organization.hourBands.emptyNext',
  'rotation.builder.error.noTeams',
  'rotation.builder.error.effectiveUnchosen',
  'rotation.shiftTypes.empty',
  'rotation.shiftTypes.emptyNext',
  'rotation.shiftTypes.error.kindMissing',
  'smjene.empty',
  'smjene.emptyNext',
  'ljudi.form.error.levelUnpicked',
  'ljudi.form.error.allowanceEmpty',
];

/** The pilot- or fire-specific literal a message carries, or `null`. */
function pilotLiteralIn(message: string): string | null {
  const patterns: readonly RegExp[] = [
    /vatrog|požar|pozar|intervencij|dežurstv|dezurstv|\bdvd\b|zapovjedni/iu,
    /(?<![\p{L}\p{N}])(?:Dan(?! od 24 sata)(?! \{)|Noć|Slobodno)(?![\p{L}\p{N}])/u,
    /(?<![\p{L}\p{N}])(?:četiri|4)\s+smjen/iu,
    /(?<![\p{L}\p{N}])12\s*(?:h|sati|sata)(?![\p{L}\p{N}])/iu,
  ];
  for (const pattern of patterns) {
    const found = pattern.exec(message);
    if (found !== null) return found[0];
  }
  return null;
}

describe('a fresh organization is told nothing pilot- or fire-specific (story 19.4, DI-8)', () => {
  it('sweeps the onboarding namespace and the fresh organization’s empty states', () => {
    // STORY 22.3 (DI-8, SM-C3): *Moj turnus*'s namespace too.
    const keys = [
      ...leafKeys(resource()).filter((key) => key.startsWith('onboarding.') || key.startsWith('mojTurnus.')),
      ...FRESH_ORGANIZATION_KEYS,
    ];
    expect(keys.filter((key) => key.startsWith('mojTurnus.')).length, 'no mojTurnus keys to sweep').toBeGreaterThan(40);
    expect(keys.filter((key) => key.startsWith('onboarding.')).length, 'no onboarding keys to sweep').toBeGreaterThan(50);
    const found = keys
      .map((key) => ({ key, hit: pilotLiteralIn(String(messageAt(key))) }))
      .filter((entry) => entry.hit !== null);
    for (const key of FRESH_ORGANIZATION_KEYS) expect(messageAt(key), `${key} is not in hr.json`).toBeTypeOf('string');
    expect(found).toEqual([]);
  });

  it('would notice each kind of literal, and not the day that is no shift name', () => {
    expect(pilotLiteralIn('Primjer: DVD Kaštel')).not.toBeNull();
    expect(pilotLiteralIn('Vatrogasna smjena')).not.toBeNull();
    expect(pilotLiteralIn('radni „Dan” i „Noć”')).not.toBeNull();
    expect(pilotLiteralIn('neradni Slobodno')).not.toBeNull();
    expect(pilotLiteralIn('četiri smjene')).not.toBeNull();
    expect(pilotLiteralIn('4 smjene')).not.toBeNull();
    expect(pilotLiteralIn('smjena od 12 sati')).not.toBeNull();
    expect(pilotLiteralIn('12 h')).not.toBeNull();
    expect(pilotLiteralIn('Dan od 24 sata')).toBeNull();
    expect(pilotLiteralIn('Dan {day}')).toBeNull();
    expect(pilotLiteralIn('dijele dan na dva razdoblja')).toBeNull();
    expect(pilotLiteralIn('od 06:00 i drugi od 20:00')).toBeNull();
  });
});

describe('the detector reads the file it thinks it does', () => {
  // Guards the helpers themselves: a `leafKeys` that returned nothing would
  // make the key-set assertion pass against any file at all.
  it('flattens nested keys the way i18next resolves them', () => {
    expect(leafKeys({ a: { b: 'x', c: 'y' }, d: 'z' }).sort()).toEqual(['a.b', 'a.c', 'd']);
  });

  it('collects every message, however deeply nested', () => {
    const walked = leafKeys({ one: { two: { three: 'deep' } } });

    expect(walked).toEqual(['one.two.three']);
  });

  it('would notice an exclamation mark, a hyphen range and smjena', () => {
    // The sweeps above are only as good as their patterns; these are the
    // shapes they must catch.
    expect('Spremljeno!').toContain('!');
    expect('19:00-07:00').toMatch(/\d\s*-\s*\d/);
    expect('Tip smjene'.toLowerCase()).toContain('smjen');
  });

  it('would notice smjen for a team anywhere, and the Shift Type outside its scopes', () => {
    // The self-test for the sweep, on every polarity it decides.
    expect(teamTermOutOfTurn('ljudi.caption', 'Popis smjena')).toBe(true);
    expect(teamTermOutOfTurn('smjena.heading', 'Smjena')).toBe(true);
    expect(teamTermOutOfTurn('ljudi.caption', 'Popis osoba')).toBe(false);
    // STORY 21.22 (E-6): the team screens say *Tim* / *Timovi*, never `smjen`,
    // and never the Shift Type.
    expect(teamTermOutOfTurn('smjene.heading', 'Timovi')).toBe(false);
    expect(teamTermOutOfTurn('smjene.count', '{count, plural, one {# tim} few {# tima} other {# timova}}')).toBe(false);
    expect(teamTermOutOfTurn('smjene.heading', 'Smjene')).toBe(true);
    expect(teamTermOutOfTurn('smjene.count', '{count, plural, one {# smjena}}')).toBe(true);
    expect(teamTermOutOfTurn('smjene.name', 'Tip smjene')).toBe(true);
    expect(teamTermOutOfTurn('smjene.name', 'Tipovi smjena')).toBe(true);
    // A key that names a team, in a scope where `smjen` is a shift, still may
    // not say it; and the listed team labels whose path does not say so.
    expect(teamTermOutOfTurn('kalendar.noTeam', 'Nisi član nijedne smjene.')).toBe(true);
    expect(teamTermOutOfTurn('kalendar.noTeam', 'Nisi član nijednog tima.')).toBe(false);
    expect(teamTermOutOfTurn('kalendar.mode.sve', 'Sve smjene')).toBe(true);
    expect(teamTermOutOfTurn('kalendar.mode.sve', 'Svi timovi')).toBe(false);
    expect(teamTermOutOfTurn('danas.admin.week.region', 'Ovaj tjedan po smjenama')).toBe(true);
    expect(teamTermOutOfTurn('sati.organization.team', 'Smjena')).toBe(true);
    expect(teamTermOutOfTurn('filter.chip.teamAll', 'Smjena: sve')).toBe(true);
    expect(teamTermOutOfTurn('filter.chip.teamAll', 'Tim: svi')).toBe(false);
    expect(teamTermOutOfTurn('filter.team', 'Tip smjene')).toBe(true);
    expect(teamTermOutOfTurn('ljudi.directory.lede', 'Tko je u kojoj smjeni.')).toBe(true);
    expect(teamTermOutOfTurn('print.ownNoTeam', 'Moj raspored: {name} · bez smjene')).toBe(true);
    // STORY 21.24: the product's name shares the stem and is never the Team.
    expect(teamTermOutOfTurn('auth.brand.name', 'Smjenko')).toBe(false);
    expect(teamTermOutOfTurn('signup.email.recovery.body', 'Za račun u Smjenku zatražena je nova lozinka.')).toBe(false);
    expect(teamTermOutOfTurn('signup.email.recovery.body', 'Za račun u Smjenku iz smjene A')).toBe(true);
    // STORY 2.2b's namespace, on both polarities: the term passes in any
    // inflection; a bare `smjena` beside it, or instead of it, does not; and
    // the term anywhere outside the namespace is still out of turn.
    expect(teamTermOutOfTurn('rotation.shiftTypes.heading', 'Tipovi smjena')).toBe(false);
    expect(teamTermOutOfTurn('rotation.shiftTypes.add', 'Dodaj tip smjene')).toBe(false);
    expect(teamTermOutOfTurn('rotation.shiftTypes.count', '{count, plural, few {# tipa smjene}}')).toBe(false);
    expect(teamTermOutOfTurn('rotation.shiftTypes.name', 'Naziv smjene')).toBe(true);
    expect(teamTermOutOfTurn('rotation.shiftTypes.name', 'Tip smjene iz smjene A')).toBe(true);
    // Near misses: words that START with `tip` but are not the term.
    expect(teamTermOutOfTurn('rotation.shiftTypes.name', 'Tipka smjene')).toBe(true);
    expect(teamTermOutOfTurn('rotation.shiftTypes.name', 'Tipično smjena')).toBe(true);
    expect(teamTermOutOfTurn('rotation.shiftTypes.name', 'Prototip smjene')).toBe(true);
    expect(teamTermOutOfTurn('rotation.shiftTypes.name', 'Tipovima smjena')).toBe(false);
    expect(teamTermOutOfTurn('rotation.pattern.heading', 'Tip smjene')).toBe(true);
    expect(teamTermOutOfTurn('organization.hourBands.name', 'Tip smjene')).toBe(true);
    // STORY 2.3b, as renamed by 21.22: the builder says the Team as *tim*,
    // and never the Shift Type; its one rostered-shift refusal may say `smjen`.
    expect(teamTermOutOfTurn('rotation.builder.offsetsHeading', 'Timovi i pomaci')).toBe(false);
    expect(teamTermOutOfTurn('rotation.builder.offsetsHeading', 'Smjene i pomaci')).toBe(true);
    expect(teamTermOutOfTurn('rotation.builder.offsetOf', 'Pomak smjene {name}')).toBe(true);
    expect(teamTermOutOfTurn('rotation.builder.patternLede', 'Isti tip smjene može se ponoviti.')).toBe(true);
    expect(teamTermOutOfTurn('rotation.builder.overrides.refused.taken', 'U promjeni je za ovu smjenu.')).toBe(false);
    expect(teamTermOutOfTurn('rotation.builder.overrides.refused.taken', 'Tip smjene')).toBe(true);
    expect(teamTermOutOfTurn('rotation.builder.overrides.amend.type', 'Tip smjene')).toBe(false);
    expect(teamTermOutOfTurn('rotation.builder.overrides.refused.archived', 'Smjena ili tip smjene je arhiviran.')).toBe(true);
    expect(teamTermOutOfTurn('rotation.builder.overrides.refused.archived', 'Tim ili tip smjene je arhiviran.')).toBe(false);
    // STORY 3.5b: the day detail's override copy says the Shift Type, and
    // `smjen` only inside the term; elsewhere in `kalendar` `smjen` is a shift.
    expect(teamTermOutOfTurn('kalendar.detail.override.set.type', 'Tip smjene')).toBe(false);
    expect(teamTermOutOfTurn('kalendar.detail.override.set.heading', 'Promijeni tip smjene')).toBe(false);
    expect(teamTermOutOfTurn('kalendar.detail.override.remove.prompt', 'Ukloniti izmjenu smjene A?')).toBe(true);
    expect(teamTermOutOfTurn('kalendar.detail.title', 'Tip smjene')).toBe(true);
    expect(teamTermOutOfTurn('kalendar.swap.given', 'Tvoja smjena')).toBe(false);
    expect(teamTermOutOfTurn('rotation.builder.patternLede', 'Tipovi smjena')).toBe(true);
    expect(teamTermOutOfTurn('rotation.builder.patternLede', 'Isti tip može se ponoviti.')).toBe(false);
    expect(teamTermOutOfTurn('rotation.builderx.heading', 'Smjena')).toBe(true);
    // STORY 2.4: the stepper's step names sit under the builder's namespace —
    // `Tipovi` alone passes, the Shift Type term does not.
    expect(teamTermOutOfTurn('rotation.builder.stepper.step.types', 'Tipovi')).toBe(false);
    expect(teamTermOutOfTurn('rotation.builder.stepper.step.types', 'Tipovi smjena')).toBe(true);
    expect(teamTermOutOfTurn('rotation.pattern.heading', 'Smjena')).toBe(true);
    // STORY 4.1b: a worked shift in *Sati*, never the Shift Type.
    expect(teamTermOutOfTurn('sati.shiftCount', '{count, plural, one {# smjena}}')).toBe(false);
    expect(teamTermOutOfTurn('sati.shifts', 'Tip smjene')).toBe(true);
    expect(teamTermOutOfTurn('satix.shifts', 'Smjene')).toBe(true);
    expect(teamTermOutOfTurn('filterx.team', 'Smjena')).toBe(true);
    // Story 5.4e: the one guard line names the shift; its siblings still may not.
    expect(teamTermOutOfTurn('ljudi.leaveRecord.replacementStays', 'Dino ostaje na smjeni Smjena C')).toBe(false);
    expect(teamTermOutOfTurn('ljudi.leaveRecord.replacementStays', 'Tip smjene')).toBe(true);
    expect(teamTermOutOfTurn('ljudi.leaveRecord.replacementsUnknown', 'na smjeni')).toBe(true);
    // History and onboarding name the Team and the Shift Type: the term only.
    expect(teamTermOutOfTurn('history.record.shiftType', 'Tip smjene')).toBe(false);
    expect(teamTermOutOfTurn('history.record.team', 'Smjena')).toBe(true);
    expect(teamTermOutOfTurn('onboarding.step.teams', 'Smjene')).toBe(true);
    expect(teamTermOutOfTurn('onboarding.step.shiftTypes', 'Tipovi smjena')).toBe(false);
  });

  it('names every team Tim or Timovi, and the namespaces that name only teams say it (story 21.22)', () => {
    // E-6's literal sweep, read off the file: every message that names a team
    // ({@link teamLabelled}) is free of `smjen`, the product's name and the
    // Shift Type's term (`Tim ili tip smjene`) aside, and there are enough of them that the sweep cannot pass empty.
    const labelled = leafKeys(resource()).filter((key) => teamLabelled(key));
    const saying = labelled.filter((key) =>
      String(messageAt(key)).toLowerCase().replace(PRODUCT_NAME, '').replace(SHIFT_TYPE_TERM, '').includes('smjen'),
    );

    expect(labelled.length).toBeGreaterThan(150);
    expect(saying).toEqual([]);
    // The labels the epic names: navigation and page title, the dialogs, the
    // filters, the history's fields, print and the wizard's step.
    expect(messageAt('smjene.heading')).toBe('Timovi');
    expect(messageAt('smjene.addHeading')).toBe('Novi tim');
    expect(messageAt('filter.team')).toBe('Tim');
    expect(messageAt('history.field.team')).toBe('Tim');
    expect(messageAt('print.ownNoTeam')).toBe('Moj raspored: {name} · bez tima');
    expect(messageAt('onboarding.step.teams')).toBe('Timovi');
    for (const key of TEAM_LABEL_KEYS) expect(messageAt(key), key).toBeTypeOf('string');
  });

  it('resolves a nested key path to its message and a wrong one to nothing', () => {
    // `messageAt` is what both key-shape assertions read through. A version
    // that returned `undefined` for everything would make the ICU check pass
    // vacuously on a typo'd key name.
    expect(String(messageAt('count.days'))).toContain('plural');
    expect(typeof messageAt('auth.heading')).toBe('string');
    expect(messageAt('auth.headng')).toBeUndefined();
  });
});
