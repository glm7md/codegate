// Deliberately complex function for CodeGate demo
// Expected: High cyclomatic AND cognitive complexity

export function processPayment(user: User, cart: Cart, options: PaymentOptions): PaymentResult {
  // Cyclomatic: 1 (base) + many decision points
  // Cognitive: nesting penalties will stack up

  if (!user) {
    if (options.allowGuest) {
      if (cart.total > 0) {
        if (validateCart(cart)) {
          if (options.paymentMethod === 'credit') {
            if (user.creditScore > 600) {
              for (const item of cart.items) {
                if (item.requiresVerification) {
                  if (!verifyItem(item)) {
                    if (options.strictMode) {
                      return { success: false, reason: 'Verification failed' };
                    } else {
                      console.warn('Item verification skipped');
                    }
                  }
                }
                if (item.isDigital) {
                  if (!processDigitalItem(item)) {
                    return { success: false, reason: 'Digital processing failed' };
                  }
                } else {
                  if (!processPhysicalItem(item)) {
                    if (options.retryPhysical) {
                      if (!retryPhysicalItem(item)) {
                        return { success: false, reason: 'Physical processing failed after retry' };
                      }
                    } else {
                      return { success: false, reason: 'Physical processing failed' };
                    }
                  }
                }
              }
            } else {
              if (options.allowLowCredit) {
                return processWithLowCredit(user, cart);
              } else {
                return { success: false, reason: 'Credit score too low' };
              }
            }
          } else if (options.paymentMethod === 'paypal') {
            if (user.paypalVerified) {
              return processPayPal(user, cart);
            } else {
              return { success: false, reason: 'PayPal not verified' };
            }
          } else if (options.paymentMethod === 'crypto') {
            if (validateCryptoWallet(options.walletAddress)) {
              return processCrypto(user, cart, options.walletAddress!);
            } else {
              return { success: false, reason: 'Invalid wallet address' };
            }
          }
        } else {
          return { success: false, reason: 'Cart validation failed' };
        }
      } else {
        return { success: false, reason: 'Cart is empty' };
      }
    } else {
      return { success: false, reason: 'Guest checkout not allowed' };
    }
  } else {
    if (!user.isActive) {
      if (options.allowInactive) {
        return processPayment({ ...user, isActive: true }, cart, options);
      } else {
        return { success: false, reason: 'User account inactive' };
      }
    }
    // ... more nesting
    return processPaymentInternal(user, cart, options);
  }
}

function validateCart(cart: Cart): boolean {
  return cart.items.length > 0 && cart.total > 0;
}

function verifyItem(item: CartItem): boolean {
  return item.id !== 'banned';
}

function processDigitalItem(item: CartItem): boolean {
  return true;
}

function processPhysicalItem(item: CartItem): boolean {
  return item.weight !== undefined;
}

function retryPhysicalItem(item: CartItem): boolean {
  return true;
}

function processWithLowCredit(user: User, cart: Cart): PaymentResult {
  return { success: true, transactionId: 'low-credit-' + Date.now() };
}

function processPayPal(user: User, cart: Cart): PaymentResult {
  return { success: true, transactionId: 'paypal-' + Date.now() };
}

function validateCryptoWallet(address: string | undefined): boolean {
  return !!address && address.length === 42;
}

function processCrypto(user: User, cart: Cart, address: string): PaymentResult {
  return { success: true, transactionId: 'crypto-' + Date.now() };
}

function processPaymentInternal(user: User, cart: Cart, options: PaymentOptions): PaymentResult {
  return { success: true, transactionId: 'internal-' + Date.now() };
}

interface User {
  id: string;
  creditScore: number;
  paypalVerified: boolean;
  isActive: boolean;
}

interface Cart {
  items: CartItem[];
  total: number;
}

interface CartItem {
  id: string;
  requiresVerification: boolean;
  isDigital: boolean;
  weight?: number;
}

interface PaymentOptions {
  allowGuest: boolean;
  paymentMethod: 'credit' | 'paypal' | 'crypto';
  strictMode: boolean;
  retryPhysical: boolean;
  allowLowCredit: boolean;
  allowInactive: boolean;
  walletAddress?: string;
}

interface PaymentResult {
  success: boolean;
  transactionId?: string;
  reason?: string;
}