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
  accepting deposits. One address can receive all coins of its networks. */
  crypto: [
    {
      name: "Bitcoin",
      coins: "Bitcoin (BTC)",
      networks: "the Bitcoin network",
      address: "",
      format: /^(bc1[02-9ac-hj-np-z]{11,71}|[13][1-9A-HJ-NP-Za-km-z]{25,34})$/,
    },
    {
      name: "Ethereum",
      coins: "ETH, USDC, USDT, BNB, POL and other tokens",
      networks: "Ethereum, Base, Arbitrum, Polygon or BNB Chain",
      address: "",
      format: /^0x[0-9a-fA-F]{40}$/,
    },
    {
      name: "Solana",
      coins: "SOL, USDC, USDT and other tokens",
      networks: "Solana",
      address: "",
      format: /^[1-9A-HJ-NP-Za-km-z]{32,44}$/,
    },
  ],
};
