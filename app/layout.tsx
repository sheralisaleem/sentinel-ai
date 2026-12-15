import type { Metadata } from 'next';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/space-grotesk/400.css';
import '@fontsource/space-grotesk/500.css';
import '@fontsource/space-grotesk/600.css';
import '@fontsource/space-grotesk/700.css';
import './styles.css';
import './console.css';
import './station.css';
import { SimulationProvider } from './simulation';
import { themeBootstrap } from './theme-settings';

export const metadata: Metadata = {
  title: 'Sentinel AI | Emergency Response Simulator',
  description: 'Observe seven autonomous agents coordinating an urban emergency response.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{ __html: themeBootstrap }}/></head><body><SimulationProvider>{children}</SimulationProvider></body></html>;
}
