import http from './09-http-rest/http.mjs';
import restAndUrls from './09-http-rest/rest-and-urls.mjs';

export default {
  id: 'http-rest',
  order: 9,
  title: 'HTTP & REST',
  description:
    "Speak the web's protocol fluently: requests and responses, method semantics, status codes, headers, URLs, and the REST conventions every JSON API is built on.",
  modules: [http, restAndUrls],
};
