/**
 * @format
 */

// Must be first: provides crypto.getRandomValues for client-side UUIDs.
import 'react-native-get-random-values';
import { AppRegistry } from 'react-native';
import App from './App';
import { name as appName } from './app.json';
import { registerBackground } from './src/notifications/phone';

registerBackground();
AppRegistry.registerComponent(appName, () => App);
