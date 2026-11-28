#include <ApplicationServices/ApplicationServices.h>
#include <errno.h>
#include <poll.h>
#include <stdint.h>
#include <stdio.h>
#include <unistd.h>

int main(void) {
    const CGEventSourceStateID session = kCGEventSourceStateCombinedSessionState;
    uint32_t keys = CGEventSourceCounterForEventType(session, kCGEventKeyDown);
    uint32_t clicks = CGEventSourceCounterForEventType(session, kCGEventLeftMouseDown);
    bool held = CGEventSourceButtonState(session, kCGMouseButtonLeft);
    struct pollfd parent = { .fd = STDIN_FILENO, .events = POLLIN };

    // Closing the parent's pipe also stops the sampler if Electron exits unexpectedly.
    for (;;) {
        int result = poll(&parent, 1, 32);
        if (result < 0 && errno == EINTR) continue;
        if (result != 0) return result < 0;

        uint32_t nextKeys = CGEventSourceCounterForEventType(session, kCGEventKeyDown);
        uint32_t nextClicks = CGEventSourceCounterForEventType(session, kCGEventLeftMouseDown);
        bool nextHeld = CGEventSourceButtonState(session, kCGMouseButtonLeft);
        uint32_t taps = nextKeys - keys;
        // At most one contact per paw per sample; never queue a backlog after sleep.
        if (taps > 0) putchar('K');
        if (taps > 1) putchar('K');
        bool pressed = nextClicks != clicks || (nextHeld && !held);
        if (pressed) putchar('D');
        if (!nextHeld && (pressed || held)) putchar('U');
        if (taps || pressed || held != nextHeld) fflush(stdout);
        keys = nextKeys;
        clicks = nextClicks;
        held = nextHeld;
    }
}
