/* Where the money goes. This is the only place to fill in.

- An empty value ("") hides its method. If all of them are empty, the button in
  the popup is hidden too.
- Anything that can't be real, e.g. "TODO", is shown as "Not set up
  yet", and nobody can open, copy or scan it. */

const donation = {
  /* Only the name from the link: ko-fi.com/NAME */
  kofi: "kristijanros",

  /* Everyone can see these two. The name has to be the one that the bank knows,
  because banks compare it with the IBAN before they send anything. */
  iban: "HR1223400093234503425",
  ibanName: "Kristijan Rosandić",
  /* What the transfer says */
  ibanText: "SmoothZoom",

  /* Addresses from your own wallet, not from an exchange: these can change or stop
  accepting deposits. One address can receive all coins of its networks.
  "scheme" is what opens wallet apps on phones. The others have no common one. The
  functions are texts that get translated. */
  crypto: [
    {
      name: "Bitcoin",
      scheme: "bitcoin:",
      coins: () => "Bitcoin (BTC)",
      networks: () => getText("bitcoinNetwork", "the Bitcoin network"),
      address: "bc1qg8m6gu3e8veqlsap9a85qj325mljvvm984fc6j",
      format: /^(bc1[02-9ac-hj-np-z]{11,71}|[13][1-9A-HJ-NP-Za-km-z]{25,34})$/,
    },
    {
      name: "Ethereum",
      scheme: "ethereum:",
      coins: () => getText("ethereumCoins", "ETH, USDC, USDT, BNB, POL and other tokens"),
      networks: () => getText("ethereumNetworks", "Ethereum, Base, Arbitrum, Polygon or BNB Chain"),
      address: "0xaa0bf225982d6514F0Eb9c1E069C6a0AFB143B95",
      format: /^0x[0-9a-fA-F]{40}$/,
    },
    {
      name: "Solana",
      scheme: "solana:",
      coins: () => getText("solanaCoins", "SOL, USDC, USDT and other tokens"),
      networks: () => "Solana",
      address: "8BkXWyGfwHoiGj31jSkPSwbVJfHfvrWKuojqHU8CUgh3",
      format: /^[1-9A-HJ-NP-Za-km-z]{32,44}$/,
    },
    {
      name: "Tron",
      coins: () => getText("tronCoins", "USDT and TRX"),
      networks: () => getText("tronNetwork", "the Tron network"),
      address: "TBjppdnw6Lkd66Cs5R5gci6AFHBFRR4G59",
      format: /^T[1-9A-HJ-NP-Za-km-z]{33}$/,
    },
    {
      // Its other coins only arrive after they are turned on in the wallet
      name: "Stellar",
      coins: () => "Stellar (XLM)",
      networks: () => getText("stellarNetwork", "the Stellar network"),
      address: "GBKZRYDT4YB4X7L6AXU62QVYSNM36ORXJS7TWUNY5TKKF5ALFTML5R52",
      format: /^G[A-Z2-7]{55}$/,
    },
  ],
};
