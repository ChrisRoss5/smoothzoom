/* Where the money goes. This is the only place to fill in.

- An empty value ("") hides its method. If all of them are empty, the button in
  the popup is hidden too.
- Anything that can't be real, like the TODOs below, is shown as "Not set up
  yet", and nobody can open, copy or scan it. */

const donation: Record<
  "kofi" | "iban" | "ibanName" | "ibanText" | "coin" | "network" | "address",
  string
> = {
  /* Only the name from the link: ko-fi.com/NAME */
  kofi: "TODO: name on Ko-fi",

  /* Everyone can see these two. The name has to be the one that the bank knows,
  because banks compare it with the IBAN before they send anything. */
  iban: "TODO: IBAN",
  ibanName: "TODO: owner of the account",
  /* What the transfer says */
  ibanText: "SmoothZoom",

  /* From your own wallet, not from an exchange: these can change or stop
  accepting deposits. The coin and the network are only shown as text. */
  address: "TODO: address of the wallet",
  coin: "USDC",
  network: "Base",
};
