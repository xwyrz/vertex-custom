const NexusSite = require('./CrabPT');

class Site extends NexusSite {
  constructor () {
    super();
    this.name = 'CarPT';
    this.url = 'https://carpt.net/';
  }
}

module.exports = Site;
