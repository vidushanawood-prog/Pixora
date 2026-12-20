import {createPixoraApiApp} from '../server/app.ts';

const app = createPixoraApiApp({isServerless: true});

export default app;
