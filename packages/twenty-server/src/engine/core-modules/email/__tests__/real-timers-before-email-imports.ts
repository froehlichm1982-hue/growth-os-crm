// Imported first by every spec that renders mails (email templates, campaign batch template
// and delivery), so it runs before twenty-emails loads.
// twenty-emails loads react-dom/server at import time (KitEmail renders its header with
// renderToStaticMarkup); react-dom/server then keeps the timer functions it saw. Under the globally
// enabled fake timers those are fakes that never fire, and every render() hangs until the jest
// timeout. Switching to real timers before the import (not only in beforeAll) avoids that.
jest.useRealTimers();
