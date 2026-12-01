import type { RegisteredRouter } from '@tanstack/react-router';
import type { ParseKeys } from 'i18next';

/**
 * Which destinations each role reaches — as DATA, not as markup.
 *
 * UX-DR31 gives the member role five destinations and no configuration surface
 * at all; UX-DR32 adds three more for an admin (`epics.md`). `Sati` is ONE
 * destination with role-scoped content rather than two — the human decision of
 * 2026-09-04 that resolves the overlap between those two rules — and so is
 * `Ljudi` since story 7.17 (decision of 2026-10-09): the member list for an
 * admin, the team directory for a member. The totals are five and nine
 * since story 14.2 added *Povijest promjena*, admin-only (D4).
 *
 * A `.ts` module rather than a component, and that is the whole reason this file
 * exists. L2 is an ESLint `no-restricted-syntax` selector over JSX shapes:
 * `[{ label: 'Danas' }]` is neither JSX nor a `t()` call, so no selector can
 * reach it, and it is the one L2 gap a syntactic rule cannot close. Keys in a
 * plain module move the guarantee from a rule that cannot see the mapping to a
 * test that EXECUTES it — `destinations.test.ts` counts what each role yields
 * and resolves every key against `hr.json`, which no regex over a component
 * could do.
 *
 * So: translation keys, never labels. Nothing in this file renders, and a
 * string here that a person could read would be exactly the defect the file was
 * written to make impossible.
 *
 * NAVIGATION CHROME IS NOT HERE. This is part A — the route skeleton. The tab
 * bar, the sidebar, the icons and the active-destination treatment are part B,
 * and they consume this table rather than re-deriving it.
 */

/** The permission levels the database stores (`0002_…sql:140`). `member_role`
 *  rather than `member`, because the glossary reserves "Member" for the person
 *  and a synonym is a contract violation. */
export type MemberRole = 'admin' | 'member_role';

/**
 * A `nav.*` key, typed off the resource file.
 *
 * `ParseKeys` is what `t()` itself is typed against (`lib/i18n/index.ts:100-106`
 * declares `resources: { translation: typeof hr }`), so a key misspelt or
 * absent from `hr.json` is a `pnpm typecheck` failure here for the same reason
 * it is at a call site. The `Extract` narrows it to this file's own namespace,
 * so `auth.heading` in the table below would not compile either.
 */
export type NavigationKey = Extract<ParseKeys, `nav.${string}`>;

/**
 * A path the router actually registered.
 *
 * `string` would defeat the premise this whole story rests on. Eight routes are
 * built now, before their screens exist, because TanStack Router 1.170.32
 * typechecks `<Link to>` against the route tree — and part B renders its links
 * from the table below, so a `string` here widens straight past that check and
 * a typo'd path becomes a link to nowhere that compiles.
 *
 * `RegisteredRouter` is the augmentation `router.ts` declares, so this resolves
 * to the union of every registered path and a typo is a `pnpm typecheck`
 * failure. It reaches the router by TYPE only — nothing here imports `@/router`,
 * so no module cycle is created.
 */
export type RegisteredPath = keyof RegisteredRouter['routesByPath'];

/**
 * The two groups the navigation shows its destinations in: *Pregled*, the
 * places a person works in, and *Postavke*, the configuration an admin sets up
 * once and rarely revisits. The sidebar and the *Više* sheet draw the same two
 * headings (`shell.moreGroup.*`) from this one field.
 */
export type DestinationGroup = 'overview' | 'settings';

/**
 * STORY 22.2 (AD-29): the two kinds of account a destination is for, as roles
 * are DATA. An operator-provisioned organization (`organization`) sees
 * exactly the destinations it saw before; a personal account (`personal`,
 * `isPersonalAccount`) sees its own six. Never inferred from a member count, a
 * role or a missing team.
 */
export type Audience = 'organization' | 'personal';

/** One destination: the key that labels it, the path that reaches it, the
 *  roles that may, and the group it is shown under. */
export interface Destination {
  /** The label's translation key. NEVER the label. */
  readonly key: NavigationKey;
  /** The registered route path (`router.ts`). */
  readonly path: RegisteredPath;
  /** Every role that reaches it. */
  readonly roles: readonly MemberRole[];
  /** *Pregled* or *Postavke*. Only an admin-only destination may be a setting
   *  (UX-DR31: a member has no configuration surface), which
   *  `destinations.test.ts` asserts. */
  readonly group: DestinationGroup;
  /** STORY 22.2: the kinds of account that reach it (AD-29). */
  readonly audiences: readonly Audience[];
}

const EVERYONE: readonly MemberRole[] = ['member_role', 'admin'];
const ADMIN_ONLY: readonly MemberRole[] = ['admin'];
/** Both kinds of account: the person's own places. */
const ANY_ACCOUNT: readonly Audience[] = ['organization', 'personal'];
/** An operator-provisioned organization only: teams, colleagues, decisions (P-3). */
const ORGANIZATION_ONLY: readonly Audience[] = ['organization'];
/** A personal account only (story 22.2). */
const PERSONAL_ONLY: readonly Audience[] = ['personal'];

/**
 * Every destination, in BINDING ORDER.
 *
 * The array's own order is the order — there is deliberately no `order: 3`
 * field beside an array index, because that is two sources of truth for one
 * fact and only one of them can be the one that renders. `destinationsFor`
 * preserves it by filtering rather than sorting, and `destinations.test.ts`
 * pins both sequences exactly rather than as sets.
 *
 * The admin's destinations follow the shared four rather than interleaving
 * them: UX-DR32 describes them as GROUPED configuration, so a member and an
 * admin see the same first four in the same order. `Ljudi` keeps its place
 * among them although a member reaches it too (story 7.17): a member's list is
 * a subsequence of the table, so it is their fifth.
 *
 * TYPED AS A NON-EMPTY TUPLE, which is a claim about the table rather than a
 * formality. `/` forwards a signed-in visitor to the FIRST entry here
 * (`pages/index.tsx`), so "there is a first entry" is a property callers
 * depend on — and under `noUncheckedIndexedAccess` a plain array type makes
 * `[0]` possibly `undefined`, which leaves every caller to invent a fallback
 * for a case this file rules out. There is no honest fallback: an empty table
 * means a signed-in person belongs nowhere. The type says so here, beside the
 * entries that make it true, instead of being asserted away at each call site.
 */
export const DESTINATIONS: readonly [Destination, ...Destination[]] = [
  { key: 'nav.danas', path: '/danas', roles: EVERYONE, group: 'overview', audiences: ANY_ACCOUNT },
  { key: 'nav.kalendar', path: '/kalendar', roles: EVERYONE, group: 'overview', audiences: ANY_ACCOUNT },
  // ONE entry, not two. The role decides what `Sati` shows, never whether a
  // second destination by the same name exists.
  { key: 'nav.sati', path: '/sati', roles: EVERYONE, group: 'overview', audiences: ANY_ACCOUNT },
  { key: 'nav.godisnji', path: '/godisnji', roles: EVERYONE, group: 'overview', audiences: ANY_ACCOUNT },
  // ADMIN-ONLY BUT NOT A SETTING: the conflicts an admin decides are daily
  // work, so Za odluku sits under *Pregled* with the places a person works in.
  { key: 'nav.zaOdluku', path: '/za-odluku', roles: ADMIN_ONLY, group: 'overview', audiences: ORGANIZATION_ONLY },
  // STORY 21.4 (UX-DR72): *Ručni raspored*, the month planned by hand.
  // ADMIN-ONLY daily work, so under *Pregled* beside *Za odluku*; on a phone
  // it is in *Više*.
  { key: 'nav.rucniRaspored', path: '/rucni-raspored', roles: ADMIN_ONLY, group: 'overview', audiences: ORGANIZATION_ONLY },
  // ROLE-SCOPED TOO (story 7.17): the member list for an admin, the read-only
  // directory of who is on which team for a member.
  { key: 'nav.ljudi', path: '/ljudi', roles: EVERYONE, group: 'overview', audiences: ORGANIZATION_ONLY },
  // STORY 14.2: the change history. ADMIN-ONLY (D4) and read, never set up,
  // so it sits under *Pregled* after Ljudi; on a phone it is in *Više*.
  { key: 'nav.povijestPromjena', path: '/povijest-promjena', roles: ADMIN_ONLY, group: 'overview', audiences: ORGANIZATION_ONLY },
  // STORY 21.26 (UX-DR84): *Timovi i raspored*, the teams, their people, their
  // rotation and the shift types on one page. ADMIN-ONLY set-up, so the first
  // of *Postavke*; on a phone it is in *Više*.
  { key: 'nav.timoviIRaspored', path: '/timovi-i-raspored', roles: ADMIN_ONLY, group: 'settings', audiences: ORGANIZATION_ONLY },
  { key: 'nav.postavkeRotacije', path: '/postavke-rotacije', roles: ADMIN_ONLY, group: 'settings', audiences: ORGANIZATION_ONLY },
  // STORY 22.2 (AD-29, UX-DR87): *Moj turnus*, the person's own shifts and
  // turnus; a personal account's alone (its admin is the person).
  { key: 'nav.mojTurnus', path: '/moj-turnus', roles: ADMIN_ONLY, group: 'settings', audiences: PERSONAL_ONLY },
  { key: 'nav.organizacija', path: '/organizacija', roles: ADMIN_ONLY, group: 'settings', audiences: ORGANIZATION_ONLY },
  // STORY 22.2 (P-11): the same page for a personal account, named *Postavke*:
  // its time, leave year, hour bands and holidays, nothing of an organization's.
  { key: 'nav.postavke', path: '/organizacija', roles: ADMIN_ONLY, group: 'settings', audiences: PERSONAL_ONLY },
];

/** The kind of account a session is in (story 22.2): `isPersonalAccount`'s answer as an audience. */
export function audienceOf(personal: boolean): Audience {
  return personal ? 'personal' : 'organization';
}

/**
 * The destinations a role reaches, in binding order. STORY 22.2: in a
 * personal account (`personal`) those for its audience; an organization's
 * list is exactly what it was.
 */
export function destinationsFor(role: MemberRole, personal = false): readonly Destination[] {
  const audience = audienceOf(personal);

  return DESTINATIONS.filter((destination) => destination.roles.includes(role) && destination.audiences.includes(audience));
}

/**
 * Whether a pathname is AT a destination or inside it.
 *
 * `pathname === path` was the whole of this and it was wrong in one direction
 * that has not arrived yet and will: every destination here is a section rather
 * than a leaf, so the moment one of them has a child route — Epic 2's day view
 * under `Kalendar` is already planned — an exact comparison drops the
 * current-destination signal exactly where a person is deepest in the
 * application and most needs to know where they are. The failure is silent, and
 * it takes `aria-current` with it, so the loss lands hardest on the reader who
 * cannot see the styling either.
 *
 * THE SEPARATOR IS PART OF THE PREFIX. `startsWith(path)` alone would light
 * `Danas` up on a hypothetical `/danasnji`, which is the classic prefix bug;
 * `${path}/` is what makes the match about path SEGMENTS rather than about
 * characters.
 *
 * Here rather than in the chrome for the reason everything else in this module
 * is: a `.tsx` is collected by nothing (AD-15), and this is a rule with two
 * polarities worth executing.
 */
export function isCurrentDestination(pathname: string, path: string): boolean {
  return pathname === path || pathname.startsWith(`${path}/`);
}

/**
 * *Obavijesti* (story 10.3): the person's own notification settings, for
 * every role. A ROUTE, NEVER A DESTINATION: it is not in `DESTINATIONS`, and
 * the chrome draws it as a fixed row in *Više* and the profile menu, as it
 * draws *Instaliraj*.
 */
export const NOTIFICATIONS_PATH: RegisteredPath = '/obavijesti';

/**
 * *Kalendar na mobitelu* (story 16.5): the person's own calendar link and a
 * month's `.ics`, for every role. A ROUTE, NEVER A DESTINATION, on
 * *Obavijesti*'s terms: the chrome draws it as a fixed row after
 * *Obavijesti*, in *Više* and the profile menu.
 */
export const CALENDAR_FEED_PATH: RegisteredPath = '/kalendar-na-mobitelu';

/** The four paths a phone bar shows as tabs. Exactly four, by type. */
type PhoneTabs = readonly [RegisteredPath, RegisteredPath, RegisteredPath, RegisteredPath];

/**
 * The phone bar's four fixed tabs per role (story 7.3), as DATA.
 *
 * Below 640 px the bar is five equal cells: these four and *Više*. A member's
 * fifth destination, Ljudi (story 7.17), is in their *Više* under *Pregled*.
 * An admin's four trade Sati and Godišnji for Za odluku and Ljudi, the two an
 * admin opens most; the rest stay one press away in *Više*.
 *
 * Paths rather than keys, and checked against `destinationsFor` by
 * `destinations.test.ts`: a tab the role does not reach would be dropped by
 * the filter below, and the test fails on the missing tab instead.
 *
 * READ AS A SET. The tabs render in BINDING ORDER (the table's), because
 * `phoneNavigationFor` filters the role's list rather than mapping this tuple.
 * The two orders coincide today, and `destinations.test.ts` asserts the tabs
 * equal this tuple as a sequence, so reordering one without the other fails
 * there instead of rendering an order nobody wrote.
 */
export const PHONE_TABS: Readonly<Record<MemberRole, PhoneTabs>> = {
  member_role: ['/danas', '/kalendar', '/sati', '/godisnji'],
  admin: ['/danas', '/kalendar', '/za-odluku', '/ljudi'],
};

/**
 * STORY 22.2 (AD-29): a personal account's four tabs, whatever its role: its
 * own four places, and *Moj turnus* and *Postavke* in *Više*.
 */
export const PERSONAL_PHONE_TABS: PhoneTabs = ['/danas', '/kalendar', '/sati', '/godisnji'];

/** A list of destinations split into the two groups, each in binding order. */
export interface GroupedDestinations {
  /** The places a person works in (*Pregled*). */
  readonly overview: readonly Destination[];
  /** The configuration (*Postavke*). */
  readonly settings: readonly Destination[];
}

/**
 * Splits a list by `group`, keeping binding order inside each group. The
 * sidebar groups a role's whole list with it, the *Više* sheet what is left
 * after the tabs: one rule for both, so the two cannot disagree about where a
 * destination belongs.
 *
 * A FIELD, NOT THE ROLES. The sheet once derived its groups from who reaches a
 * row, which held while every admin-only row was configuration. The sidebar
 * shows Za odluku too, which is admin-only and daily work, so the group is
 * stated on the entry and the role rule is a test instead.
 */
export function groupDestinations(list: readonly Destination[]): GroupedDestinations {
  return {
    overview: list.filter((destination) => destination.group === 'overview'),
    settings: list.filter((destination) => destination.group === 'settings'),
  };
}

/** What the phone shows: the four tabs, and the rest grouped for *Više*. */
export interface PhoneNavigation {
  /** The bar's tabs, in binding order. */
  readonly tabs: readonly Destination[];
  /** Everything else this role reaches, in binding order, split in the two groups. */
  readonly more: GroupedDestinations;
}

/**
 * The phone layout for a role: its tabs, and the remaining destinations in
 * binding order, grouped exactly as the sidebar groups them.
 */
export function phoneNavigationFor(role: MemberRole, personal = false): PhoneNavigation {
  const reached = destinationsFor(role, personal);
  const tabPaths: readonly string[] = personal ? PERSONAL_PHONE_TABS : PHONE_TABS[role];
  const tabs = reached.filter((destination) => tabPaths.includes(destination.path));
  const rest = reached.filter((destination) => !tabPaths.includes(destination.path));

  return { tabs, more: groupDestinations(rest) };
}
