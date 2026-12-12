/**
 * AssetSchema.ts — Metadata Schemas for Assets, Projects & Studio Settings
 */

import type { HardwareModePreference } from '../engine/hardware/HardwareProfiler';

export type AssetType = 'sprite' | 'texture' | 'background' | 'sfx' | 'vanilla-pack';
export type AssetVisibility = 'public' | 'private';

export interface AssetRecord {
  id: string;
  name: string;
  author: string;
  type: AssetType;
  visibility: AssetVisibility;
  dataUrlOrJson: string;
  tags: string[];
  createdAt: number;
  glow?: number;
}

export type ProjectTemplate =
  | 'mountain-platformer'
  | 'neon-worms'
  | 'space-shooter'
  | 'blank-canvas';

export type ProjectLanguage = 'ts-webgl2' | 'js-webgl2' | 'html5-canvas' | 'rust-wasm';

export interface ProjectRecord {
  id: string;
  name: string;
  language: ProjectLanguage;
  template: ProjectTemplate;
  code: string;
  assets: AssetRecord[];
  githubRepo?: string;
  updatedAt: number;
  createdAt: number;
}

export interface StudioSettings {
  displayName: string;
  avatarColor: string;
  hardwareMode: HardwareModePreference;
  aiProvider: 'local' | 'gemini' | 'custom';
  geminiApiKey: string;
  customEndpointUrl: string;
  customApiKey: string;
  githubHubRepo: string;
  githubPat: string;
}

export const DEFAULT_STUDIO_SETTINGS: StudioSettings = {
  displayName: 'Origin Architect',
  avatarColor: '#00F0FF',
  hardwareMode: 'auto',
  aiProvider: 'local',
  geminiApiKey: '',
  customEndpointUrl: '',
  customApiKey: '',
  githubHubRepo: 'cosmic-inc/xo-origin-hub',
  githubPat: '',
};
