#!/usr/bin/env bash
# Integration tests for gno.land/r/nym-berty000/social.
#
# Usage:
#   ./test.sh
#   CHAIN_ID=dev NODE_ADDR=http://localhost:26657 ./test.sh
#
# Each run generates fresh alice/bob keys with unique names so it is safe to
# run multiple times against a persistent chain without name collisions.

set -euo pipefail
cd "$(dirname "$0")"

# Isolated keybase in a tmp directory; cleaned up on exit.
GNOHOME=$(mktemp -d)
export GNOHOME
trap 'rm -rf "$GNOHOME"' EXIT

source env.sh

echo "=== dSocial realm tests ==="
echo "    chain:  $CHAIN_ID @ $NODE_ADDR"
echo "    run id: $RUN_ID"
echo "    home:   $GNOHOME"
echo ""

# ── Setup: import funder key ──────────────────────────────────────────────────
echo "--- Setup: importing keys ---"

OUT=$(import_key "$TEST1_NAME" "$TEST1_MNEMONIC") \
    || { echo "[FAIL] could not import test1 key: $OUT" >&2; exit 1; }
ok "test1 imported  ($TEST1_ADDR)"

ALICE_ADDR=$(generate_key "$ALICE_NAME") \
    || { echo "[FAIL] could not generate alice key" >&2; exit 1; }
[ -n "$ALICE_ADDR" ] && ok "alice generated ($ALICE_ADDR) as $ALICE_NAME" \
                     || { echo "[FAIL] could not generate alice key" >&2; exit 1; }

BOB_ADDR=$(generate_key "$BOB_NAME") \
    || { echo "[FAIL] could not generate bob key" >&2; exit 1; }
[ -n "$BOB_ADDR" ]   && ok "bob generated   ($BOB_ADDR) as $BOB_NAME" \
                     || { echo "[FAIL] could not generate bob key" >&2; exit 1; }

echo ""

# ── Setup: fund accounts ──────────────────────────────────────────────────────
# Minimum balance required to cover gas for all transactions in the suite.
MIN_BALANCE=30000000   # 30 GNOT in ugnot (storage fees are ~1.5 GNOT per write)

echo "--- Setup: funding accounts ---"

BAL=$(balance_ugnot "$ALICE_ADDR")
if [ "${BAL:-0}" -lt "$MIN_BALANCE" ]; then
    OUT=$(fund "$ALICE_ADDR" 50000000ugnot)
    assert_contains "alice funded" "$OUT" "OK"
else
    ok "alice already has sufficient funds (${BAL}ugnot)"
fi

BAL=$(balance_ugnot "$BOB_ADDR")
if [ "${BAL:-0}" -lt "$MIN_BALANCE" ]; then
    OUT=$(fund "$BOB_ADDR" 50000000ugnot)
    assert_contains "bob funded" "$OUT" "OK"
else
    ok "bob already has sufficient funds (${BAL}ugnot)"
fi

echo ""

# ── Terms of use ──────────────────────────────────────────────────────────────
echo "--- Terms of use ---"

OUT=$(qeval "GetTermsHash()")
echo "$OUT"
TERMS_HASH=$(qstring "$OUT")
[ -n "$TERMS_HASH" ] && ok "terms hash = $TERMS_HASH" || fail "could not read terms hash"

OUT=$(tx PostMessage "$ALICE_NAME" --args "Before accepting terms" 2>&1) || true
assert_contains "PostMessage before AcceptTerms fails" "$OUT" "terms of use not accepted"

OUT=$(tx AcceptTerms "$ALICE_NAME" --args "$TERMS_HASH" 2>&1)
assert_contains "alice accepts terms" "$OUT" "OK"
OUT=$(tx AcceptTerms "$BOB_NAME" --args "$TERMS_HASH" 2>&1)
assert_contains "bob accepts terms" "$OUT" "OK"

echo ""

# ── 1. PostMessage ────────────────────────────────────────────────────────────
echo "--- 1. PostMessage ---"

OUT=$(tx PostMessage "$ALICE_NAME" --args "Hello from the test suite!")
echo "$OUT"
assert_contains "PostMessage succeeds" "$OUT" "OK"
THREAD_ID=$(parse_uint "$OUT")
[ -n "$THREAD_ID" ] && ok "thread id = $THREAD_ID" || fail "could not parse thread id"

echo ""

# ── 2. Render user page ───────────────────────────────────────────────────────
echo "--- 2. Render user page ---"

OUT=$(qrender "$ALICE_ADDR")
echo "$OUT"
assert_contains "post visible in render" "$OUT" "Hello from the test suite"

echo ""


# ── 4. GetJsonUserPostsInfo ───────────────────────────────────────────────────
echo "--- 4. GetJsonUserPostsInfo ---"

OUT=$(qeval "GetJsonUserPostsInfo(address(\"$ALICE_ADDR\"))")
echo "$OUT"
assert_contains "returns n_threads" "$OUT" 'n_threads'

echo ""

# ── 5. PostReply ──────────────────────────────────────────────────────────────
echo "--- 5. PostReply ---"

OUT=$(tx PostReply "$BOB_NAME" \
    --args "$ALICE_ADDR" \
    --args "$THREAD_ID" \
    --args "$THREAD_ID" \
    --args "Nice post!")
echo "$OUT"
assert_contains "PostReply succeeds" "$OUT" "OK"
REPLY_ID=$(parse_uint "$OUT")
[ -n "$REPLY_ID" ] && ok "reply id = $REPLY_ID" || fail "could not parse reply id"

echo ""

# ── 6. AddReaction ────────────────────────────────────────────────────────────
echo "--- 6. AddReaction (gnod) ---"

OUT=$(tx AddReaction "$BOB_NAME" \
    --args "$ALICE_ADDR" \
    --args "$THREAD_ID" \
    --args "$THREAD_ID" \
    --args "0")
echo "$OUT"
assert_contains "AddReaction succeeds" "$OUT" "OK"

echo ""

# ── 7. Follow ─────────────────────────────────────────────────────────────────
echo "--- 7. Follow ---"

OUT=$(tx Follow "$BOB_NAME" --args "$ALICE_ADDR")
echo "$OUT"
assert_contains "Follow succeeds" "$OUT" "OK"

OUT=$(qeval "GetJsonFollowers(address(\"$ALICE_ADDR\"), 0, 10)")
echo "$OUT"
assert_contains "bob in alice's followers" "$OUT" "$BOB_ADDR"

echo ""

# ── 8. RefreshHomePosts ───────────────────────────────────────────────────────
# refreshHomePosts only picks up posts made AFTER the follow, so alice posts
# a second message here before bob refreshes.
echo "--- 8. RefreshHomePosts ---"

OUT=$(tx PostMessage "$ALICE_NAME" --args "Second post after follow!")
echo "$OUT"
assert_contains "alice second post succeeds" "$OUT" "OK"
SECOND_ID=$(parse_uint "$OUT")

OUT=$(tx RefreshHomePosts "$BOB_NAME" --args "$BOB_ADDR")
echo "$OUT"
assert_contains "RefreshHomePosts succeeds" "$OUT" "OK"

OUT=$(qeval "GetJsonHomePosts(address(\"$BOB_ADDR\"), 0, 5)")
echo "$OUT"
assert_contains "alice's post in bob's home feed" "$OUT" "Second post after follow"

echo ""

# ── 9. Unfollow ───────────────────────────────────────────────────────────────
echo "--- 9. Unfollow ---"

OUT=$(tx Unfollow "$BOB_NAME" --args "$ALICE_ADDR")
echo "$OUT"
assert_contains "Unfollow succeeds" "$OUT" "OK"

OUT=$(qeval "GetJsonFollowers(address(\"$ALICE_ADDR\"), 0, 10)")
echo "$OUT"
assert_not_contains "bob no longer in alice's followers" "$OUT" "$BOB_ADDR"

echo ""

# ── 10. ListJsonUsersByPrefix ─────────────────────────────────────────────────
echo "--- 10. ListJsonUsersByPrefix ---"

OUT=$(qeval "ListJsonUsersByPrefix(\"\", 20)")
echo "$OUT"
assert_contains "returns a JSON list"       "$OUT" "["
assert_contains "alice appears in results"  "$OUT" "$ALICE_ADDR"

echo ""

# ── 11. Reports ───────────────────────────────────────────────────────────────
echo "--- 11. Reports ---"

OUT=$(tx ReportPost "$BOB_NAME" \
    --args "$ALICE_ADDR" --args "$THREAD_ID" --args "$THREAD_ID" \
    --args "spam" --args "" 2>&1)
echo "$OUT"
assert_contains "ReportPost succeeds" "$OUT" "OK"

OUT=$(tx ReportPost "$BOB_NAME" \
    --args "$ALICE_ADDR" --args "$THREAD_ID" --args "$THREAD_ID" \
    --args "spam" --args "" 2>&1) || true
assert_contains "second report by the same account is rejected" "$OUT" "already reported"

OUT=$(qrender "_moderation")
assert_contains "moderator page lists the report reason" "$OUT" "spam"

echo ""

# ── 12. HidePost ──────────────────────────────────────────────────────────────
echo "--- 12. HidePost ---"

TOP="[]UserAndPostID{{UserPostAddr: address(\"$ALICE_ADDR\"), PostID: $THREAD_ID}}"
OUT=$(qeval "GetJsonTopPostsByID($TOP)")
assert_contains "thread visible before hiding" "$OUT" "Hello from the test suite"

OUT=$(tx HidePost "$TEST1_NAME" \
    --args "$ALICE_ADDR" --args "$THREAD_ID" --args "$THREAD_ID" \
    --args "spam" --args "integration test" 2>&1)
echo "$OUT"
assert_contains "HidePost by the admin succeeds" "$OUT" "OK"

OUT=$(qeval "GetJsonTopPostsByID($TOP)")
echo "$OUT"
assert_not_contains "hidden thread absent from GetJsonTopPostsByID" "$OUT" "Hello from the test suite"

echo ""

# ── 13. Block ─────────────────────────────────────────────────────────────────
echo "--- 13. Block ---"

OUT=$(tx Block "$ALICE_NAME" --args "$BOB_ADDR" 2>&1)
assert_contains "alice blocks bob" "$OUT" "OK"

OUT=$(tx PostReply "$BOB_NAME" \
    --args "$ALICE_ADDR" --args "$SECOND_ID" --args "$SECOND_ID" \
    --args "Reply from a blocked account" 2>&1) || true
assert_contains "blocked bob cannot reply" "$OUT" "blocked by the author"

OUT=$(tx Unblock "$ALICE_NAME" --args "$BOB_ADDR" 2>&1)
assert_contains "alice unblocks bob" "$OUT" "OK"

OUT=$(qrender "_moderation")
assert_contains "moderator page lists the block" "$OUT" "$ALICE_ADDR blocked $BOB_ADDR"
assert_contains "moderator page lists the unblock" "$OUT" "$ALICE_ADDR unblocked $BOB_ADDR"

echo ""

# ── 14. Ban ───────────────────────────────────────────────────────────────────
echo "--- 14. Ban ---"

OUT=$(tx Ban "$TEST1_NAME" \
    --args "$BOB_ADDR" --args "60" --args "spam" --args "integration test" 2>&1)
echo "$OUT"
assert_contains "Ban by the admin succeeds" "$OUT" "OK"

OUT=$(tx PostMessage "$BOB_NAME" --args "Posting while banned" 2>&1) || true
assert_contains "banned bob cannot post" "$OUT" "banned until"

echo ""

# ── 15. GetTermsText ──────────────────────────────────────────────────────────
echo "--- 15. GetTermsText ---"

OUT=$(qeval "GetTermsText()")
if [ -n "$(qstring "$OUT")" ]; then
    ok "terms text parses like the app's parseQEvalString"
else
    fail "terms text is not a parsable string"
    echo "       output was: $OUT" >&2
fi

echo ""

# ── 16. A dismissal takes a post out of its reporter's reports ───────────────
echo "--- 16. Dismissal ---"

CAROL_ADDR=$(generate_key "$CAROL_NAME")
[ -n "$CAROL_ADDR" ] && ok "carol generated ($CAROL_ADDR) as $CAROL_NAME" || fail "could not generate carol key"
OUT=$(fund "$CAROL_ADDR" 50000000ugnot)
assert_contains "carol funded" "$OUT" "OK"
OUT=$(tx AcceptTerms "$CAROL_NAME" --args "$TERMS_HASH" 2>&1)
assert_contains "carol accepts the terms" "$OUT" "OK"

OUT=$(tx PostMessage "$ALICE_NAME" --args "A post carol reports" 2>&1)
assert_contains "alice posts" "$OUT" "OK"
REPORTED_ID=$(parse_uint "$OUT")
REPORTED_KEY="content:$ALICE_ADDR/$REPORTED_ID/$REPORTED_ID"
REPORTED_TOP="[]UserAndPostID{{UserPostAddr: address(\"$ALICE_ADDR\"), PostID: $REPORTED_ID}}"

OUT=$(tx ReportPost "$CAROL_NAME" \
    --args "$ALICE_ADDR" --args "$REPORTED_ID" --args "$REPORTED_ID" \
    --args "spam" --args "" 2>&1)
assert_contains "carol reports alice's post" "$OUT" "OK"
OUT=$(qeval "GetJsonModerationState(address(\"$CAROL_ADDR\"))")
assert_contains "the post is among carol's reports" "$OUT" "$REPORTED_KEY"

OUT=$(tx DismissReports "$CAROL_NAME" --args "$REPORTED_KEY" --args "spam" --args "" 2>&1) || true
assert_contains "carol cannot dismiss" "$OUT" "unauthorized"

OUT=$(tx DismissReports "$TEST1_NAME" --args "$REPORTED_KEY" --args "spam" --args "integration test" 2>&1)
echo "$OUT"
assert_contains "the admin dismisses the reports" "$OUT" "OK"
OUT=$(qeval "GetJsonModerationState(address(\"$CAROL_ADDR\"))")
assert_not_contains "the post is no longer among carol's reports" "$OUT" "$REPORTED_KEY"
OUT=$(qeval "GetJsonTopPostsByID($REPORTED_TOP)")
assert_contains "the post is still shown to everyone" "$OUT" "A post carol reports"

OUT=$(tx ReportPost "$CAROL_NAME" \
    --args "$ALICE_ADDR" --args "$REPORTED_ID" --args "$REPORTED_ID" \
    --args "spam" --args "" 2>&1)
assert_contains "carol can report it again" "$OUT" "OK"
OUT=$(tx HidePost "$TEST1_NAME" \
    --args "$ALICE_ADDR" --args "$REPORTED_ID" --args "$REPORTED_ID" \
    --args "spam" --args "integration test" 2>&1)
assert_contains "the admin hides it" "$OUT" "OK"
OUT=$(qeval "GetJsonTopPostsByID($REPORTED_TOP)")
assert_not_contains "a hidden post is shown to no one" "$OUT" "A post carol reports"
OUT=$(qeval "GetJsonModerationState(address(\"$CAROL_ADDR\"))")
assert_contains "a hidden post stays among carol's reports" "$OUT" "$REPORTED_KEY"

echo ""

# ── 17. RefreshName refreshes the signer's own name ──────────────────────────
echo "--- 17. RefreshName ---"

# Carol posts before registering a name: the realm lists her under her address.
OUT=$(tx PostMessage "$CAROL_NAME" --args "Carol before her name" 2>&1)
assert_contains "carol posts before registering a name" "$OUT" "OK"
OUT=$(qeval "ListJsonUsersByPrefix(\"$CAROL_ADDR\", 5)")
assert_contains "carol is listed under her address" "$OUT" "$CAROL_ADDR"

OUT=$(register_nym "$CAROL_NAME" "$CAROL_NYM" 2>&1)
echo "$OUT"
assert_contains "carol registers $CAROL_NYM through r/sys/namereg/v0" "$OUT" "OK"
OUT=$(qeval "ListJsonUsersByPrefix(\"$CAROL_NYM\", 5)")
assert_not_contains "search does not know her name before a refresh" "$OUT" "$CAROL_NYM"

# Someone else's refresh is about the signer, never carol.
OUT=$(tx RefreshName "$ALICE_NAME" 2>&1)
assert_contains "alice's RefreshName succeeds" "$OUT" "OK"
OUT=$(qeval "ListJsonUsersByPrefix(\"$CAROL_NYM\", 5)")
assert_not_contains "alice's refresh leaves carol under her address" "$OUT" "$CAROL_NYM"

# Carol refreshes through a session key: the realm sees carol, the master account.
OUT=$(generate_key "$CAROL_SESSION_NAME")
[ -n "$OUT" ] && ok "carol's session key generated ($OUT)" || fail "could not generate the session key"
OUT=$(create_session "$CAROL_NAME" "$CAROL_SESSION_NAME" 2>&1)
echo "$OUT"
assert_contains "carol authorizes the session key" "$OUT" "OK"
OUT=$(tx_session RefreshName "$CAROL_SESSION_NAME" "$CAROL_ADDR" 2>&1)
echo "$OUT"
assert_contains "RefreshName signed by carol's session key succeeds" "$OUT" "OK"
OUT=$(qeval "ListJsonUsersByPrefix(\"$CAROL_NYM\", 5)")
assert_contains "search lists carol under $CAROL_NYM" "$OUT" "$CAROL_NYM"
OUT=$(qeval "ListJsonUsersByPrefix(\"$CAROL_ADDR\", 5)")
assert_not_contains "carol is no longer listed under her address" "$OUT" "$CAROL_ADDR"
OUT=$(qeval "GetJsonUserByName(\"$CAROL_NYM\")")
assert_contains "her name opens her account" "$OUT" "$CAROL_ADDR"

# An account the realm doesn't know gets an error.
DAVE_ADDR=$(generate_key "$DAVE_NAME")
OUT=$(fund "$DAVE_ADDR" 10000000ugnot)
assert_contains "dave funded" "$OUT" "OK"
OUT=$(tx RefreshName "$DAVE_NAME" 2>&1) || true
assert_contains "RefreshName fails for an account without posts or follows" "$OUT" "no posts or follows for the caller"

echo ""

# ── Result ────────────────────────────────────────────────────────────────────
if [ "$FAILURES" -eq 0 ]; then
    echo "=== All tests passed ==="
else
    echo "=== $FAILURES test(s) FAILED ===" >&2
    exit 1
fi
