import { useEffect, useState } from 'react';
import { HashRouter, Route, Routes } from 'react-router-dom';
import { Header } from '../components/Header';
import { startSync } from '../data/sync/engine';
import { HoerenHub, HoerenMode, HoerenSetMenu } from '../features/hoeren/HoerenPage';
import { FlinkiPage } from '../features/home/FlinkiPage';
import { HomePage } from '../features/home/HomePage';
import { LesenHub, LesenMode, LesenSetMenu } from '../features/lesen/LesenPage';
import { LessonHome, LessonRunRoute } from '../features/lessons/LessonPage';
import { ProfilePage } from '../features/progress/ProfilePage';
import { TeacherPage } from '../features/progress/TeacherPage';
import { useAutoPush } from '../features/progress/useAutoPush';
import { UbenHub, UbenSet } from '../features/questions/UbenPage';
import { SprechenHub, SprechenPage } from '../features/sprechen/SprechenPage';
import { SpeakAiHub } from '../features/sprechen-ai/SpeakAiPage';
import { WheelPage } from '../features/wheel/WheelPage';
import { prefs, type Scale } from '../lib/prefs';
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

  return (
    <HashRouter>
      <ShareImport />
      <UpdatePrompt />
      <Header scale={scale} onScaleChange={setScale} />
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/wheel" element={<WheelPage />} />
        <Route path="/sprechen" element={<SprechenHub />} />
        <Route path="/sprechen-ai" element={<SpeakAiHub />} />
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
    </HashRouter>
  );
}
