## Summary

<!-- What changed and why. -->

## Testing

- [ ] Server: `npm run typecheck && npm test` (in `server/`)
- [ ] Mobile: `npm run typecheck && npm run lint && npm test` (in `mobile/`)
- [ ] Checked on the emulator / a phone (for UI changes)

## Checklist

- [ ] No secrets, `.env` files or database credentials in the diff
- [ ] Schema change? Migration generated (`npm run db:generate`) and noted here
- [ ] New user-facing text added to all locale files
