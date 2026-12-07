/**
 * App.tsx — XO Origin Studio Shell (OLED Black + Neon Glassmorphic UI)
 */

import { useEffect, useState } from 'react';
import { CodeGenerator } from '../ai/CodeGenerator';
import type { VanillaPack } from '../engine/addons/AddonSchema';
import { HardwareProfiler } from '../engine/hardware/HardwareProfiler';
import type { AssetRecord, ProjectRecord, StudioSettings } from '../hub/AssetSchema';
import { localVault } from '../hub/LocalVault';
import { PillNavBar, type StudioTab } from './components/PillNavBar';
import { TVFocusWrapper } from './components/TVFocusWrapper';
import { EditorWorkspace } from './pages/EditorWorkspace';
import { ProfilePage } from './pages/ProfilePage';
import { ProjectsPage } from './pages/ProjectsPage';
import { TexturesHubPage } from './pages/TexturesHubPage';

function createStarterProjects(): ProjectRecord[] {
  const now = Date.now();
  return [
    {
      id: 'demo_mountain_platformer',
      name: 'Sunset Mountain Quest',
      language: 'ts-webgl2',
      template: 'mountain-platformer',
      code: CodeGenerator.generateStarterCode('Sunset Mountain Quest', 'mountain-platformer'),
      assets: [],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'demo_neon_worms',
      name: 'Neon Worms Arena',
      language: 'ts-webgl2',
      template: 'neon-worms',
      code: CodeGenerator.generateStarterCode('Neon Worms Arena', 'neon-worms'),
      assets: [],
      createdAt: now - 1000,
      updatedAt: now - 1000,
    },
  ];
}

export default function App() {
  const [activeTab, setActiveTab] = useState<StudioTab>('projects');
  const [settings, setSettings] = useState<StudioSettings>(() => {
    const loaded = localVault.getSettings();
    HardwareProfiler.setPreference(loaded.hardwareMode);
    return loaded;
  });
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);
  const [pendingAsset, setPendingAsset] = useState<AssetRecord | null>(null);
  const [installedPacks, setInstalledPacks] = useState<VanillaPack[]>([]);

  useEffect(() => {
    void localVault.listProjects().then(async (saved) => {
      if (saved.length === 0) {
        const starters = createStarterProjects();
        for (const s of starters) {
          await localVault.saveProject(s);
        }
        setProjects(starters);
      } else {
        setProjects(saved);
      }
    });
  }, []);

  const handleSaveSettings = (next: StudioSettings) => {
    setSettings(next);
    localVault.saveSettings(next);
  };

  const handleCreateProject = (project: ProjectRecord) => {
    setProjects((prev) => [project, ...prev]);
    void localVault.saveProject(project);
    setEditingProjectId(project.id);
  };

  const handleUpdateProject = (updated: ProjectRecord) => {
    setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    void localVault.saveProject(updated);
  };

  const handleDeleteProject = (id: string) => {
    setProjects((prev) => prev.filter((p) => p.id !== id));
    void localVault.deleteProject(id);
    if (editingProjectId === id) setEditingProjectId(null);
  };

  const handleUseAssetInGame = (asset: AssetRecord) => {
    setPendingAsset(asset);
    if (!editingProjectId && projects[0]) {
      setEditingProjectId(projects[0].id);
    }
    setActiveTab('projects');
  };

  const activeProject = editingProjectId
    ? projects.find((p) => p.id === editingProjectId) ?? null
    : null;

  return (
    <TVFocusWrapper className="w-full h-full bg-black text-white relative overflow-hidden">
      {/* Subtle OLED Ambient Backdrop Glow */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-40 -left-40 w-96 h-96 rounded-full bg-cyan-500/10 blur-[120px]" />
        <div className="absolute -bottom-40 -right-40 w-96 h-96 rounded-full bg-violet-600/10 blur-[120px]" />
      </div>

      {/* Main Content */}
      <main className="relative z-10 w-full h-full">
        {activeProject ? (
          <EditorWorkspace
            project={activeProject}
            settings={settings}
            pendingAssetToUse={pendingAsset}
            onConsumePendingAsset={() => setPendingAsset(null)}
            onUpdateProject={handleUpdateProject}
            onBackToProjects={() => setEditingProjectId(null)}
          />
        ) : activeTab === 'projects' ? (
          <ProjectsPage
            projects={projects}
            onOpenProject={(p) => setEditingProjectId(p.id)}
            onCreateProject={handleCreateProject}
            onDeleteProject={handleDeleteProject}
          />
        ) : activeTab === 'hub' ? (
          <TexturesHubPage settings={settings} onUseInGame={handleUseAssetInGame} />
        ) : (
          <ProfilePage
            settings={settings}
            onSaveSettings={handleSaveSettings}
            installedPacks={installedPacks}
            onInstallPack={(pack) =>
              setInstalledPacks((prev) => [pack, ...prev.filter((x) => x.id !== pack.id)])
            }
          />
        )}
      </main>

      {/* Bottom Floating Pill Navigation Bar (shown on Projects / Hub / Profile) */}
      {!activeProject && <PillNavBar activeTab={activeTab} onSelectTab={setActiveTab} />}
    </TVFocusWrapper>
  );
}
