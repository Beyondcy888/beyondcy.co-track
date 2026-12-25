// Small stroke icons (decorative: always paired with visible or screen-reader text).
const base = {
  width: 16,
  height: 16,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
  focusable: 'false',
};

const make = (paths) =>
  function Icon(props) {
    return (
      <svg {...base} {...props}>
        {paths}
      </svg>
    );
  };

export const IconPlus = make(<path d="M12 5v14M5 12h14" />);
export const IconSearch = make(
  <>
    <circle cx="11" cy="11" r="6.5" />
    <path d="m20 20-4.2-4.2" />
  </>,
);
export const IconChevronLeft = make(<path d="m14.5 6-6 6 6 6" />);
export const IconChevronRight = make(<path d="m9.5 6 6 6-6 6" />);
export const IconChevronDown = make(<path d="m6 9.5 6 6 6-6" />);
export const IconX = make(<path d="M6 6l12 12M18 6 6 18" />);
export const IconMenu = make(<path d="M4 7h16M4 12h16M4 17h16" />);
export const IconGrid = make(
  <>
    <rect x="4" y="4" width="6.5" height="6.5" rx="1.5" />
    <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5" />
    <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5" />
    <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5" />
  </>,
);
export const IconLayers = make(
  <>
    <path d="m12 4 8 4-8 4-8-4 8-4Z" />
    <path d="m4 12 8 4 8-4" />
    <path d="m4 16 8 4 8-4" />
  </>,
);
export const IconUser = make(
  <>
    <circle cx="12" cy="8.5" r="3.5" />
    <path d="M5 19.5c1.2-3.2 3.8-4.8 7-4.8s5.8 1.6 7 4.8" />
  </>,
);
export const IconUsers = make(
  <>
    <circle cx="9" cy="9" r="3.2" />
    <path d="M3.5 19c.9-2.9 3-4.4 5.5-4.4s4.6 1.5 5.5 4.4" />
    <path d="M15.5 6.2a3 3 0 0 1 0 5.6M17.5 14.9c1.5.6 2.5 1.9 3 4.1" />
  </>,
);
export const IconLogOut = make(
  <>
    <path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4" />
    <path d="M9 16l-4-4 4-4M5 12h10" />
  </>,
);
export const IconTrash = make(
  <>
    <path d="M4.5 7h15M9.5 7V4.8h5V7" />
    <path d="M6.5 7l.8 12.2h9.4L17.5 7" />
  </>,
);
export const IconComment = make(<path d="M5 5.5h14v10H10l-4 3.5v-3.5H5z" />);
export const IconExternal = make(
  <>
    <path d="M13.5 4.5h6v6M19.5 4.5 11 13" />
    <path d="M18 14v4.5a1 1 0 0 1-1 1H5.5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1H10" />
  </>,
);
export const IconCheck = make(<path d="m5 12.5 4.5 4.5L19 7.5" />);
export const IconPencil = make(<path d="M15.5 5.5l3 3L8.5 18.5H5.5v-3z" />);
export const IconCalendar = make(
  <>
    <rect x="4" y="5.5" width="16" height="14.5" rx="2" />
    <path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" />
  </>,
);
/** The sidebar toggle: a panel with its left column (like reference 1). */
export const IconPanel = make(
  <>
    <rect x="3.5" y="4.5" width="17" height="15" rx="3" />
    <path d="M9.5 4.5v15" />
  </>,
);
export const IconTarget = make(
  <>
    <circle cx="12" cy="12" r="8" />
    <circle cx="12" cy="12" r="4.2" />
    <circle cx="12" cy="12" r="0.9" fill="currentColor" />
  </>,
);
export const IconMore = make(
  <>
    <circle cx="6" cy="12" r="1.3" fill="currentColor" stroke="none" />
    <circle cx="12" cy="12" r="1.3" fill="currentColor" stroke="none" />
    <circle cx="18" cy="12" r="1.3" fill="currentColor" stroke="none" />
  </>,
);
export const IconImage = make(
  <>
    <rect x="3.5" y="5" width="17" height="14" rx="2.5" />
    <circle cx="9" cy="10" r="1.6" />
    <path d="m4.5 17.5 5-4.5 3.5 3 2.5-2 4 3.5" />
  </>,
);
export const IconMove = make(<path d="M12 4v16M8 7.5 12 4l4 3.5M8 16.5l4 3.5 4-3.5" />);
export const IconInfo = make(
  <>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 11v5.5" />
    <circle cx="12" cy="7.8" r="0.8" fill="currentColor" stroke="none" />
  </>,
);
export const IconAlert = make(
  <>
    <path d="M12 4.5 20.5 19h-17z" />
    <path d="M12 10v4" />
    <circle cx="12" cy="16.6" r="0.8" fill="currentColor" stroke="none" />
  </>,
);
export const IconInstagram = make(
  <>
    <rect x="4" y="4" width="16" height="16" rx="4.5" />
    <circle cx="12" cy="12" r="3.6" />
    <circle cx="16.6" cy="7.4" r="0.6" fill="currentColor" />
  </>,
);

// ---- update v3: photos, projects, calendar drag, reminder, status board
export const IconCamera = make(
  <>
    <path d="M4 8.5a2 2 0 0 1 2-2h1.6l1.2-1.8h6.4l1.2 1.8H18a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z" />
    <circle cx="12" cy="12.6" r="3.3" />
  </>,
);
export const IconCrop = make(
  <>
    <path d="M7 3.5V15a2 2 0 0 0 2 2h11.5" />
    <path d="M3.5 7H15a2 2 0 0 1 2 2v11.5" />
  </>,
);
/** Projects: a flag on its pole (never used for content). */
export const IconFlag = make(
  <>
    <path d="M6 20.5V4" />
    <path d="M6 5h10.2l-2.2 3.6 2.2 3.6H6" />
  </>,
);
export const IconCheckCircle = make(
  <>
    <circle cx="12" cy="12" r="8.5" />
    <path d="m8.2 12.3 2.6 2.6 5-5.4" />
  </>,
);
export const IconLock = make(
  <>
    <rect x="5.5" y="10.5" width="13" height="9" rx="2" />
    <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
  </>,
);
export const IconClock = make(
  <>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 7.5V12l3 2" />
  </>,
);
export const IconArrowDown = make(<path d="M12 5v14M6.5 13.5 12 19l5.5-5.5" />);
export const IconArrowUpRight = make(<path d="M8 16 16.5 7.5M9.5 7.5h7v7" />);
export const IconUndo = make(<path d="M8.5 7.5 4.5 11.5l4 4M5 11.5h9a5 5 0 0 1 0 10h-2" />);
export const IconLink = make(
  <>
    <path d="M10.5 13.5a3.5 3.5 0 0 0 5 0l3-3a3.5 3.5 0 0 0-5-5l-1 1" />
    <path d="M13.5 10.5a3.5 3.5 0 0 0-5 0l-3 3a3.5 3.5 0 0 0 5 5l1-1" />
  </>,
);
export const IconSparkle = make(<path d="M12 4.5l1.7 4.6 4.8 1.4-4.8 1.6L12 17l-1.7-4.9-4.8-1.6 4.8-1.4zM18.5 15.5l.6 1.7 1.7.6-1.7.6-.6 1.7-.6-1.7-1.7-.6 1.7-.6z" />);
export const IconHistory = make(
  <>
    <path d="M4.5 12a7.5 7.5 0 1 0 2.4-5.5" />
    <path d="M4.5 5.5v3.6h3.6M12 8.5V12l2.5 1.8" />
  </>,
);

// ------------------------------------------------------------ update v4
/** Content plan view (a table). */
export const IconTable = make(
  <>
    <rect x="3.5" y="4.5" width="17" height="15" rx="2" />
    <path d="M3.5 9.5h17M3.5 14.5h17M9.5 9.5v10" />
  </>,
);
/** Status board view (columns). */
export const IconColumns = make(
  <>
    <rect x="3.5" y="4.5" width="5" height="15" rx="1.5" />
    <rect x="9.5" y="4.5" width="5" height="10" rx="1.5" />
    <rect x="15.5" y="4.5" width="5" height="12.5" rx="1.5" />
  </>,
);
/** "Changed in Supabase": a database. */
export const IconDatabase = make(
  <>
    <ellipse cx="12" cy="6" rx="7" ry="2.75" />
    <path d="M5 6v6c0 1.5 3.1 2.75 7 2.75s7-1.25 7-2.75V6" />
    <path d="M5 12v6c0 1.5 3.1 2.75 7 2.75s7-1.25 7-2.75v-6" />
  </>,
);
/** Activity Logs. */
export const IconActivity = make(<path d="M3.5 12h3.5l2.5-6.5 5 13 2.5-6.5h3.5" />);
/** Maintenance. */
export const IconWrench = make(<path d="M14.6 6.2a4 4 0 0 0 5 5L17.4 13.4l-1.9-.4-6.9 6.9a2 2 0 0 1-2.8-2.8l6.9-6.9-.4-1.9z" />);
/** Content Control: a tray with something waiting in it. */
export const IconInbox = make(
  <>
    <path d="M4.5 13.5 7 5.5h10l2.5 8v4a1 1 0 0 1-1 1h-13a1 1 0 0 1-1-1z" />
    <path d="M4.5 13.5h4.2a3.3 3.3 0 0 0 6.6 0h4.2" />
  </>,
);
/** Notifications. */
export const IconBell = make(
  <>
    <path d="M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 2H5z" />
    <path d="M10 20.5a2 2 0 0 0 4 0" />
  </>,
);
export const IconRefresh = make(
  <>
    <path d="M19 12a7 7 0 1 1-2.05-4.95" />
    <path d="M19.5 4.5v4h-4" />
  </>,
);
// update v8: the Design Request item (a pen nib) and the Leaderboard item (a chequered race flag,
// so it reads differently from the Projects flag in the same sidebar)
export const IconPenNib = make(
  <>
    <path d="M12 20.5 5.5 14 8 5.5l4-2 4 2 2.5 8.5z" />
    <path d="M12 3.5v8" />
    <circle cx="12" cy="13" r="1.6" />
  </>,
);
export const IconRaceFlag = make(
  <>
    <path d="M5 21V4" />
    <path d="M5 4.5h14v9H5" />
    <path d="M8.5 4.5v3H5M12 7.5v3H8.5v3M15.5 4.5v3H12M19 7.5h-3.5v3H12M15.5 10.5v3" />
  </>,
);

// ------------------------------------------------------------ update v10
/** Backoffice: a tray that something is put into. */
export const IconDrawer = make(
  <>
    <path d="M4 13.5v4.25a1.75 1.75 0 0 0 1.75 1.75h12.5A1.75 1.75 0 0 0 20 17.75V13.5" />
    <path d="M12 4.5v10M8 10.75l4 3.9 4-3.9" />
  </>,
);
export const IconDownload = make(<path d="M12 4.5v10.5M7.5 11l4.5 4.2 4.5-4.2M5 19.5h14" />);
export const IconFile = make(
  <>
    <path d="M6.5 4h7l4 4v11.5a.5.5 0 0 1-.5.5H6.5a.5.5 0 0 1-.5-.5V4.5a.5.5 0 0 1 .5-.5z" />
    <path d="M13.5 4v4h4M9 12.5h6M9 15.75h4" />
  </>,
);
/** Executive summary: headed lines. */
export const IconList = make(<path d="M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01M8.5 6.5h11M8.5 12h11M8.5 17.5h7" />);
/** Account results: a line going up. */
export const IconTrend = make(<path d="M4 17.5l5-5.5 3.5 3L20 7M15.5 7H20v4.5" />);
/** Age groups: bars. */
export const IconBars = make(<path d="M5 19.5v-6M10 19.5V9M15 19.5V5M20 19.5v-8" />);
/** Gender: two halves of one circle. */
export const IconHalves = make(
  <>
    <circle cx="12" cy="12" r="8" />
    <path d="M12 4v16M12 8.5h7.2M12 12h8M12 15.5h7.2" />
  </>,
);
export const IconPin = make(
  <>
    <path d="M12 20.5c4.2-4.4 6.3-7.9 6.3-10.6a6.3 6.3 0 1 0-12.6 0c0 2.7 2.1 6.2 6.3 10.6z" />
    <circle cx="12" cy="9.8" r="2.2" />
  </>,
);
export const IconGlobe = make(
  <>
    <circle cx="12" cy="12" r="8.25" />
    <path d="M3.9 12h16.2M12 3.75c2.4 2.3 3.6 5 3.6 8.25S14.4 18 12 20.25C9.6 18 8.4 15.25 8.4 12S9.6 6 12 3.75z" />
  </>,
);
/** Audience observation: a speech bubble with lines. */
export const IconNote = make(<path d="M5 5h14v10.5h-7.5L8 19v-3.5H5zM8.5 8.75h7M8.5 11.75h4.5" />);
/** Campaigns. */
export const IconMegaphone = make(
  <>
    <path d="M4.5 10v4h3l8.5 4V6L7.5 10z" />
    <path d="M8.5 14.4l1 5h2.2l-.9-3.9M18.8 9.8a3.2 3.2 0 0 1 0 4.4" />
  </>,
);
/** Drag handle. */
export const IconGrip = make(
  <g fill="currentColor" stroke="none">
    <circle cx="9.5" cy="7" r="1.3" />
    <circle cx="14.5" cy="7" r="1.3" />
    <circle cx="9.5" cy="12" r="1.3" />
    <circle cx="14.5" cy="12" r="1.3" />
    <circle cx="9.5" cy="17" r="1.3" />
    <circle cx="14.5" cy="17" r="1.3" />
  </g>,
);
