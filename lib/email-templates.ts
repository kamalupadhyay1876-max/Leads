/** Plain text on purpose: it survives every client, and nobody minds. */
export const verifyEmail = (name: string, url: string) => ({
  subject: 'Confirm your LEads address',
  text: `Hello ${name || 'there'},

Confirm this address so you can invite your team, connect a source and take a payment:

${url}

The link works once and expires in 24 hours. If you did not sign up, ignore this and nothing happens.`,
})

export const resetEmail = (url: string) => ({
  subject: 'Reset your LEads password',
  text: `Someone asked to reset the password for this address.

${url}

The link works once and expires in 30 minutes. If it was not you, ignore this email — your password has not changed, and signing in with it will cancel the request.`,
})
