import {themes as prismThemes} from 'prism-react-renderer';
import type {Config} from '@docusaurus/types';
import type * as Preset from '@docusaurus/preset-classic';

// This runs in Node.js - Don't use client-side code here (browser APIs, JSX...)

const config: Config = {
  title: 'Teams for Linux',
  tagline: 'Unofficial Microsoft Teams desktop app for Linux, Windows and macOS',
  favicon: 'img/favicon.ico',

  // Future flags, see https://docusaurus.io/docs/api/docusaurus-config#future
  future: {
    // Opt into v4 compat, but skip the two new 3.10 opt-ins that would
    // otherwise require adding @docusaurus/faster and rewriting HTML
    // comments in existing .md files as JSX comments.
    v4: {
      removeLegacyPostBuildHeadAttribute: true,
      useCssCascadeLayers: true,
      siteStorageNamespacing: true,
      fasterByDefault: false,
      mdx1CompatDisabledByDefault: false,
    },
  },

  // Set the production url of your site here
  url: 'https://ismaelmartinez.github.io',
  // Set the /<baseUrl>/ pathname under which your site is served
  // For GitHub pages deployment, it is often '/<projectName>/'
  baseUrl: '/teams-for-linux/',

  // GitHub pages deployment config.
  // If you aren't using GitHub pages, you don't need these.
  organizationName: 'IsmaelMartinez', // Usually your GitHub org/user name.
  projectName: 'teams-for-linux', // Usually your repo name.

  onBrokenLinks: 'throw',

  // Even if you don't use internationalization, you can use this field to set
  // useful metadata like html lang. For example, if your site is Chinese, you
  // may want to replace "en" with "zh-Hans".
  i18n: {
    defaultLocale: 'en',
    locales: ['en'],
  },

  presets: [
    [
      'classic',
      {
        docs: {
          sidebarPath: './sidebars.ts',
          // Please change this to your repo.
          // Remove this to remove the "edit this page" links.
          editUrl:
            'https://github.com/IsmaelMartinez/teams-for-linux/tree/main/docs-site/',
          // Docs keep their root-level URLs; the home page is src/pages/index.tsx
          routeBasePath: '/',
        },
        blog: false, // Disable blog for this documentation site
        theme: {
          customCss: [
            require.resolve('@fontsource-variable/figtree/index.css'),
            './src/css/custom.css',
          ],
        },
      } satisfies Preset.Options,
    ],
  ],

  plugins: [
    [
      require.resolve('@easyops-cn/docusaurus-search-local'),
      {
        // Whether to index blog pages (we have blog disabled)
        indexBlog: false,
        // Enable highlighting of search terms in results
        highlightSearchTermsOnTargetPage: true,
        // Explode search terms for better matching
        explicitSearchResultPath: true,
        // Route base path must match docs route
        docsRouteBasePath: '/',
        // Hash search index for better caching
        hashed: true,
      },
    ],
  ],

  // Enable Mermaid support
  markdown: {
    mermaid: true,
    hooks: {
      onBrokenMarkdownLinks: 'throw',
    },
  },

  themes: ['@docusaurus/theme-mermaid'],

  themeConfig: {
    mermaid: {
      theme: {
        light: 'default',
        dark: 'dark',
      },
      options: {
        fontFamily: 'var(--ifm-font-family-base)',
      },
    },
    image: 'img/social-card.png',
    colorMode: {
      respectPrefersColorScheme: true,
    },
    navbar: {
      title: 'Teams for Linux',
      logo: {
        alt: '',
        src: 'img/logo.png',
      },
      hideOnScroll: true,
      items: [
        {
          type: 'docSidebar',
          sidebarId: 'docsSidebar',
          position: 'left',
          label: 'Documentation',
        },
        {
          to: '/installation',
          position: 'left',
          label: 'Install',
        },
        {
          to: '/troubleshooting',
          position: 'left',
          label: 'Help',
        },
        {
          href: 'https://github.com/IsmaelMartinez/teams-for-linux',
          label: 'GitHub',
          position: 'right',
        },
        {
          href: 'https://github.com/IsmaelMartinez/teams-for-linux/releases',
          label: 'Releases',
          position: 'right',
        },
      ],
    },
    docs: {
      sidebar: {
        hideable: true,
        autoCollapseCategories: true,
      },
    },
    footer: {
      style: 'dark',
      links: [
        {
          title: 'Documentation',
          items: [
            {
              label: 'Overview',
              to: '/docs',
            },
            {
              label: 'Installation',
              to: '/installation',
            },
            {
              label: 'Configuration',
              to: '/configuration',
            },
            {
              label: 'Troubleshooting',
              to: '/troubleshooting',
            },
          ],
        },
        {
          title: 'Community',
          items: [
            {
              label: 'GitHub Issues',
              href: 'https://github.com/IsmaelMartinez/teams-for-linux/issues',
            },
            {
              label: 'Matrix space',
              href: 'https://matrix.to/#/#teams-for-linux-space:matrix.org',
            },
            {
              label: 'Contributing',
              to: '/development/contributing',
            },
          ],
        },
        {
          title: 'Project',
          items: [
            {
              label: 'GitHub',
              href: 'https://github.com/IsmaelMartinez/teams-for-linux',
            },
            {
              label: 'Releases',
              href: 'https://github.com/IsmaelMartinez/teams-for-linux/releases',
            },
            {
              label: 'Privacy',
              to: '/privacy',
            },
            {
              label: 'License',
              href: 'https://github.com/IsmaelMartinez/teams-for-linux/blob/main/LICENSE.md',
            },
          ],
        },
      ],
      copyright: `Copyright © ${new Date().getFullYear()} Teams for Linux Contributors. Not affiliated with Microsoft.`,
    },
    prism: {
      theme: prismThemes.github,
      darkTheme: prismThemes.dracula,
    },
  } satisfies Preset.ThemeConfig,
};

export default config;
