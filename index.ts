import { registerRootComponent } from 'expo';

// Define a tarefa de verificação de atualização no escopo global, para
// ela existir também quando o Android acorda o aplicativo fechado só
// para rodar a verificação em segundo plano.
import './src/appUpdate';

import App from './App';

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);
