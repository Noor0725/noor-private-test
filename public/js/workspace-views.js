import {readDisplayMode} from './display-mode.js';
const view = await (readDisplayMode()==='dynamic' ? import('./night-workspace.js') : import('./static-workspace-views.js'));
export const renderWorkspacePage = view.renderNightWorkspacePage || view.renderWorkspacePage;
