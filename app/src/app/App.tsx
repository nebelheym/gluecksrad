import { HashRouter, Route, Routes } from 'react-router-dom';
import { HomePage } from '../features/home/HomePage';

// Hash routes: GitHub Pages has no SPA fallback (docs/ARCHITECTURE.md §2).
export function App() {
  return (
    <HashRouter>
      <Routes>
        <Route path="/" element={<HomePage />} />
      </Routes>
    </HashRouter>
  );
}
