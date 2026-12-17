/**
 * Electron Forge Configuration
 * Builds LyricsFlow for Windows (NSIS), macOS (DMG), Linux (AppImage/deb/rpm)
 */

import { MakerSquirrel } from '@electron-forge/maker-squirrel';
import { MakerDMG } from '@electron-forge/maker-dmg';
import { MakerDeb } from '@electron-forge/maker-deb';
import { MakerRpm } from '@electron-forge/maker-rpm';
import { MakerAppImage } from '@electron-forge/maker-appimage';
import { VitePlugin } from '@electron-forge/plugin-vite';
import { FusesPlugin } from '@electron-forge/plugin-fuses';
import { FuseV1Options, FuseVersion } from '@electron/fuses';

const config = {
  packagerConfig: {
    asar: true,
    icon: 'main/icon',
    executableName: 'LyricsFlow',
    appBundleId: 'com.lyricsflow.app',
    appCategoryType: 'public.app-category.music',
    win32metadata: {
      CompanyName: 'LyricsFlow',
      FileDescription: 'LyricsFlow — Synchronized Lyrics & Web Audio Player',
      OriginalFilename: 'LyricsFlow.exe',
      ProductName: 'LyricsFlow',
      InternalName: 'LyricsFlow'
    },
    protocols: [
      {
        name: 'LyricsFlow Protocol',
        schemes: ['lyricsflow']
      }
    ],
    fileAssociations: [
      {
        ext: ['mp3', 'm4a', 'flac', 'wav', 'aac', 'ogg', 'opus'],
        name: 'LyricsFlow Audio File',
        role: 'Viewer',
        mimeType: 'audio/*'
      }
    ]
  },
  rebuildConfig: {},
  makers: [
    new MakerSquirrel({
      name: 'LyricsFlow',
      setupIcon: 'main/icon.ico',
      loadingGif: 'build/loading.gif',
      setupExe: 'LyricsFlow-Setup-${version}.exe',
      authors: 'LyricsFlow',
      description: 'Synchronized Lyrics & Web Audio Player',
      noMsi: true,
      perMachine: false,
      createDesktopShortcut: 'always',
      createStartMenuShortcut: true,
      shortcutName: 'LyricsFlow'
    }),
    new MakerDMG({
      name: 'LyricsFlow',
      format: 'ULFO',
      icon: 'main/icon.icns',
      background: 'build/dmg-background.png',
      windowPosition: { x: 100, y: 100 },
      windowSize: { width: 540, height: 380 },
      contents: [
        { x: 130, y: 190, type: 'file' },
        { x: 410, y: 190, type: 'link', path: '/Applications' }
      ]
    }),
    new MakerDeb({
      name: 'lyricsflow',
      options: {
        icon: 'main/icon.png',
        categories: ['AudioVideo', 'Audio'],
        mimeType: 'audio/*',
        maintainer: 'LyricsFlow <support@lyricsflow.com>',
        homepage: 'https://lyricsflow.com'
      }
    }),
    new MakerRpm({
      name: 'lyricsflow',
      options: {
        icon: 'main/icon.png',
        categories: ['AudioVideo', 'Audio'],
        maintainer: 'LyricsFlow <support@lyricsflow.com>',
        homepage: 'https://lyricsflow.com'
      }
    }),
    new MakerAppImage({
      name: 'LyricsFlow',
      options: {
        icon: 'main/icon.png',
        categories: ['AudioVideo', 'Audio'],
        maintainer: 'LyricsFlow <support@lyricsflow.com>',
        homepage: 'https://lyricsflow.com'
      }
    })
  ],
  plugins: [
    new VitePlugin({
      build: [
        {
          entry: 'main/electron/main.js',
          config: 'vite.main.config.js',
          target: 'main'
        },
        {
          entry: 'main/electron/preload.cjs',
          config: 'vite.preload.config.js',
          target: 'preload'
        }
      ],
      renderer: []
    }),
    new FusesPlugin({
      version: FuseVersion.V1,
      [FuseV1Options.RunAsNode]: false,
      [FuseV1Options.EnableCookieEncryption]: true,
      [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
      [FuseV1Options.EnableNodeCliInspectArguments]: false,
      [FuseV1Options.EnableEmbeddedAsarIntegrityValidation]: true,
      [FuseV1Options.OnlyLoadAppFromAsar]: true
    })
  ],
  publishers: [
    {
      name: '@electron-forge/publisher-github',
      config: {
        repository: {
          owner: 'lyricsflow',
          name: 'player-core'
        },
        prerelease: false,
        draft: true
      }
    }
  ]
};

export default config;