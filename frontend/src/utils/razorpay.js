/**
 * Razorpay's checkout (D42): its script is loaded the first time someone
 * pays, never with the rest of the store.
 */
const SCRIPT = 'https://checkout.razorpay.com/v1/checkout.js'

let loading = null

export function loadRazorpay() {
  if (window.Razorpay) return Promise.resolve(window.Razorpay)
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = SCRIPT
    script.async = true
    script.onload = () => resolve(window.Razorpay)
    script.onerror = () => {
      loading = null
      script.remove()
      reject(new Error('The payment window could not be loaded. Check your connection and try again.'))
    }
    document.body.appendChild(script)
  })
  return loading
}

/**
 * Opens the checkout for one attempt. Resolves with the payment id and
 * signature once paid, or null when the customer closes it (a failed try
 * stays inside Razorpay's window, which offers another way to pay).
 */
export async function payWithRazorpay({ attempt, storeName, description }) {
  const Razorpay = await loadRazorpay()
  return new Promise((resolve) => {
    const checkout = new Razorpay({
      key: attempt.keyId,
      order_id: attempt.providerOrderId,
      amount: attempt.amount,
      currency: attempt.currency,
      name: storeName,
      description,
      prefill: attempt.prefill,
      theme: { color: '#22362c' },
      handler: (response) => resolve({ gatewayPaymentId: response.razorpay_payment_id, signature: response.razorpay_signature }),
      modal: { ondismiss: () => resolve(null) },
    })
    checkout.open()
  })
}
