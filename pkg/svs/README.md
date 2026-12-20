# @ndn/svs

This package is part of [NDNts](https://yoursunny.com/p/NDNts/), Named Data Networking libraries for the modern web.

This package contains **StateVectorSync** and related protocols, including:

* [StateVectorSync v3](https://named-data.github.io/StateVectorSync/Specification.html), revision 2026-07-17
  * complete unit test
  * core synchronization logic only, does not deal with Data fetching
* [SVS-PS v3](https://named-data.github.io/StateVectorSync/PubSubSpec.html), revision 2026-07-24
  * simple unit test
  * piggyback MappingData feature is not supported

Compatibility with other implementations is validated in [sync-interop](../../integ/sync-interop).
