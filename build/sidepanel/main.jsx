// FitOrSkip side panel: React + Mantine, bundled by esbuild into extension/ui/ (npm run build:ui).
import '@mantine/core/styles.css';
import './overrides.css';
import { createRoot } from 'react-dom/client';
import { MantineProvider, createTheme } from '@mantine/core';
import '../../extension/settings.js';
import { App } from './app.jsx';

const theme = createTheme({
  primaryColor: 'ink',
  primaryShade: 8,
  colors: {
    ink: ['#f4f5f7', '#e6e8ec', '#cdd1d8', '#aab1bc', '#838c9a', '#636c7a', '#4a5260', '#353c48', '#1f2430', '#0f131a'],
  },
  fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
  fontSizes: { xs: '0.75rem', sm: '0.8125rem', md: '0.875rem', lg: '1rem', xl: '1.125rem' },
  headings: {
    fontWeight: '650',
    sizes: { h1: { fontSize: '1.25rem', lineHeight: '1.3' }, h2: { fontSize: '0.9375rem', lineHeight: '1.35' }, h3: { fontSize: '0.875rem', lineHeight: '1.4' } },
  },
  defaultRadius: 'md',
  radius: { md: '8px', lg: '12px' },
  components: {
    Badge: { styles: { root: { textTransform: 'none', letterSpacing: 0, fontWeight: 650 } } },
    Paper: { defaultProps: { withBorder: true, radius: 'lg', p: 'md' } },
    // Links in blue (4.8:1 on white), not the near-black primary, so they read as links.
    Anchor: { defaultProps: { c: 'blue.8' } },
  },
});

// Mantine's default "dimmed" (gray-6) and placeholder (gray-5) greys are under 4.5:1 on white; these pass.
const cssVariablesResolver = () => ({ variables: {}, light: { '--mantine-color-dimmed': '#5b6270', '--mantine-color-placeholder': '#6b7280' }, dark: {} });

createRoot(document.getElementById('root')).render(
  <MantineProvider theme={theme} defaultColorScheme="light" cssVariablesResolver={cssVariablesResolver}>
    <App />
  </MantineProvider>,
);
