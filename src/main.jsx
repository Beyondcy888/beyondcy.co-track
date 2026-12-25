import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/tokens.css';
import './styles/base.css';
import './styles/ui.css';
import './styles/shell.css';
import './styles/auth.css';
import './styles/track.css';
import './styles/table.css';
import './styles/drawer.css';
import './styles/calendar.css';
import './styles/admin.css';
import './styles/banner.css';
import './styles/dashboard.css';
import './styles/modal.css';
import './styles/avatar.css';
import './styles/boxes.css';
import './styles/brandcards.css';
import './styles/reminder.css';
import './styles/board.css';
import './styles/projects.css';
import './styles/skeleton.css';
import './styles/skeleton-pages.css';
import './styles/v4.css';
import './styles/activity.css';
import './styles/maintenance-admin.css';
import './styles/control.css';
import './styles/nudge.css';
import './styles/clock.css';
import './styles/v7.css'; // update v7: brand-level access (People, PIC choosers)
import './styles/v8.css'; // update v8: Design Request section
import './styles/v9.css'; // update v9: the Leaderboard (flip clock, race, cards, activity calendar)
import './styles/v10.css'; // update v10: the Backoffice and the top of the Targets page
import './styles/phone.css'; // last: the phone layouts (update v6, file 03)
import App from './App.jsx';

const root = createRoot(document.getElementById('root'));

if (import.meta.env.MODE === 'mock') {
  // `npm run mock`: dev-only preview with fake data. This branch is removed from production builds.
  import('./dev/mock/MockApp.jsx').then(({ MockApp }) =>
    root.render(
      <StrictMode>
        <MockApp />
      </StrictMode>,
    ),
  );
} else {
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
