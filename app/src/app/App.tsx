import { useEffect, useState } from 'react';
import { HashRouter, Route, Routes, useLocation } from 'react-router-dom';
import { Footer } from '../components/Footer';
import { Header } from '../components/Header';
import { useStore } from '../data/store';
import { startSync } from '../data/sync/engine';
import { HelpTour } from '../features/help/HelpTour';
import { Welcome } from '../features/help/Welcome';
import { HoerenHub, HoerenMode, HoerenSetMenu } from '../features/hoeren/HoerenPage';
import { FlinkiPage } from '../features/home/FlinkiPage';
import { HomePage } from '../features/home/HomePage';
import { LesenHub, LesenMode, LesenSetMenu } from '../features/lesen/LesenPage';
import { LessonHome, LessonRunRoute } from '../features/lessons/LessonPage';
import { ProfilePage } from '../features/progress/ProfilePage';
import { TeacherPage } from '../features/progress/TeacherPage';
import { useAutoPush } from '../features/progress/useAutoPush';
import { UbenHub, UbenSet } from '../features/questions/UbenPage';
import { SchreibenHub } from '../features/schreiben/SchreibenPage';
import { SprechenHub, SprechenPage } from '../features/sprechen/SprechenPage';
import { SpeakAiHub } from '../features/sprechen-ai/SpeakAiPage';
import { WheelPage } from '../features/wheel/WheelPage';
import { motionReduced } from '../lib/confetti';
import { prefs, type Scale } from '../lib/prefs';
import { MigratePrompt } from './MigratePrompt';
import { ShareImport } from './ShareImport';
import { UpdatePrompt } from './UpdatePrompt';

// Hash routes: GitHub Pages has no SPA fallback (docs/ARCHITECTURE.md §2).
export function App() {
  const [scale, setScale] = useState<Scale>(prefs.getScale);

  useEffect(startSync, []);
  useAutoPush();

  useEffect(() => {
    document.documentElement.dataset.scale = scale;
    prefs.setScale(scale);
  }, [scale]);

  const fullMotion = useStore((st) => st.settings.fullMotion);
  useEffect(() => {
    const apply = () => {
      document.documentElement.dataset.motion = motionReduced(fullMotion) ? 'reduce' : 'full';
    };
    apply();
    const mq = matchMedia('(prefers-reduced-motion: reduce)');
    mq.addEventListener?.('change', apply);
    return () => mq.removeEventListener?.('change', apply);
  }, [fullMotion]);

  return (
    <HashRouter>
      <ShareImport />
      <UpdatePrompt />
      <MigratePrompt />
      <Welcome />
      <HelpTour />
      <Header scale={scale} onScaleChange={setScale} />
      <RouteTransition>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/wheel" element={<WheelPage />} />
          <Route path="/sprechen" element={<SprechenHub />} />
          <Route path="/sprechen-ai" element={<SpeakAiHub />} />
          <Route path="/schreiben" element={<SchreibenHub />} />
          <Route path="/sprechen/:part" element={<SprechenPage />} />
          <Route path="/flinki" element={<FlinkiPage />} />
          <Route path="/hoeren" element={<HoerenHub />} />
          <Route path="/hoeren/:setId" element={<HoerenSetMenu />} />
          <Route path="/hoeren/:setId/:mode" element={<HoerenMode />} />
          <Route path="/lesen" element={<LesenHub />} />
          <Route path="/lesen/:setId" element={<LesenSetMenu />} />
          <Route path="/lesen/:setId/:mode" element={<LesenMode />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/teacher" element={<TeacherPage />} />
          <Route path="/uben" element={<UbenHub />} />
          <Route path="/uben/l/:lessonId" element={<LessonHome />} />
          <Route path="/uben/l/:lessonId/:part" element={<LessonRunRoute />} />
          <Route path="/uben/:setId" element={<UbenSet />} />
        </Routes>
      </RouteTransition>
      <Footer />
    </HashRouter>
  );
}

/** A short fade-up on every page change. Backwards fill: no transform stays behind afterwards. */
function RouteTransition({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation();
  return (
    <div key={pathname} className="route-enter">
      {children}
    </div>
  );
}
