import { createRoot } from 'react-dom/client';
import CourseApp from '../components/course-app';
import { AccountProvider } from '../lib/learner/account';
import '@fontsource-variable/atkinson-hyperlegible-next/wght.css';
import '@fontsource/shantell-sans/latin-700.css';
import '../app/base.css';
createRoot(document.getElementById('root')!).render(
  <AccountProvider>
    <CourseApp />
  </AccountProvider>,
);
