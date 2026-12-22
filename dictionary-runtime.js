import {checkedData as read} from './growth.js?v=842cbba34cc0';
import {hashes} from './quiz-integrity.js?v=140';
export const checkedData=name=>read(name,hashes);
