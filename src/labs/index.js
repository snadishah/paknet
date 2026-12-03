// All scenarios, in the order of the book: Kurose & Ross, Computer Networking, a Top-Down Approach.
import one from './ch1.js';
import two from './ch2.js';
import three from './ch3.js';
import four from './ch4.js';
import five from './ch5.js';
import six from './ch6.js';
export const CHAPTERS = [{ n: 1, name: 'The internet' }, { n: 2, name: 'Applications' }, { n: 3, name: 'Transport' }, { n: 4, name: 'Network: moving packets' }, { n: 5, name: 'Network: choosing the way' }, { n: 6, name: 'Link layer' }];
export const LABS = [one, two, three, four, five, six].flatMap((list, i) => list.map(l => ({ ch: i + 1, ...l })));
