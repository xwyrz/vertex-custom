const NexusSite = require('./CrabPT');

class Site extends NexusSite {
  constructor () {
    super();
    this.name = 'UBits';
    this.url = 'https://ubits.club/';
  }
}

module.exports = Site;
