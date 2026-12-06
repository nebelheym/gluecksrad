import { useEffect, useState } from 'react';
import { HashRouter, Route, Routes } from 'react-router-dom';
import { Header } from '../components/Header';
import { HomePage } from '../features/home/HomePage';
import { WheelPage } from '../features/wheel/WheelPage';
import { prefs, type Scale } from '../lib/prefs';

// Hash routes: GitHub Pages has no SPA fallback (docs/ARCHITECTURE.md §2).
export function App() {
  const [scale, setScale] = useState<Scale>(prefs.getScale);

  useEffect(() => {
    document.documentElement.dataset.scale = scale;
    prefs.setScale(scale);
  }, [scale]);

  return (
    <HashRouter>
      <Header scale={scale} onScaleChange={setScale} />
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/wheel" element={<WheelPage />} />
      </Routes>
    </HashRouter>
  );
}
