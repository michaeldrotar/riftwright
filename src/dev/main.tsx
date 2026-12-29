import '@fontsource-variable/big-shoulders-stencil/wght.css';
import '@fontsource/barlow/latin-500.css';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/barlow-condensed/latin-600.css';
import '../ui/style.css';
import './dev.css';
import { render } from 'preact';
import { admin } from '../admin/admin';
import { Page } from './page';

await admin;
render(<Page />, document.getElementById('page')!);
