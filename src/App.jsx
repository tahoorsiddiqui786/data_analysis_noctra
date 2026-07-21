import React from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import AppShell from "./components/AppShell";
import LoginPage from "./pages/LoginPage";
import PlaygroundSelectionPage from "./pages/PlaygroundSelectionPage";
import DataSourceConnectionPage from "./pages/DataSourceConnectionPage";
import AggregationPage from "./pages/AggregationPage";
import BuildVisualizationPage from "./pages/BuildVisualizationPage";
import AIBuilderPage from "./pages/AIBuilderPage";
import ModelsPage from "./pages/ModelsPage";
import ReportsPage from "./pages/ReportsPage";
import SettingsPage from "./pages/SettingsPage";

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/login" replace />} />
      <Route path="/login" element={<LoginPage />} />
      <Route element={<AppShell />}>
        <Route path="/playground" element={<PlaygroundSelectionPage />} />
        <Route path="/datasource" element={<DataSourceConnectionPage />} />
        <Route path="/aggregation" element={<AggregationPage />} />
        <Route path="/build-visualization" element={<BuildVisualizationPage />} />
        <Route path="/ai-builder" element={<AIBuilderPage />} />
        <Route path="/models" element={<ModelsPage />} />
        <Route path="/reports" element={<ReportsPage />} />
        <Route path="/settings" element={<SettingsPage />} />
      </Route>
    </Routes>
  );
}
