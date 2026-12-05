---------------------------- MODULE HookSettlement ----------------------------
EXTENDS Naturals

\* One user task. Its failures are actionable and each request consumes its budget.
CONSTANT RepairBudget
VARIABLES phase, cancelled, repairs, repairsAtCancel
vars == <<phase, cancelled, repairs, repairsAtCancel>>

Init == /\ phase = "ready"
        /\ cancelled = FALSE
        /\ repairs = 0
        /\ repairsAtCancel = 0

StartCheck == /\ phase = "ready"
              /\ ~cancelled
              /\ phase' = "checking"
              /\ UNCHANGED <<cancelled, repairs, repairsAtCancel>>

Cancel == /\ ~cancelled
          /\ phase # "done"
          /\ cancelled' = TRUE
          /\ repairsAtCancel' = repairs
          /\ phase' = IF phase = "ready" THEN "done" ELSE phase
          /\ UNCHANGED repairs

\* A result may already be in flight when the process is asked to stop.
ReturnResult == /\ phase = "checking"
                /\ phase' \in {"failed", "done"}
                /\ UNCHANGED <<cancelled, repairs, repairsAtCancel>>

CanRepair == ~cancelled /\ repairs < RepairBudget

HandleFailure == /\ phase = "failed"
                 /\ IF CanRepair
                       THEN /\ repairs' = repairs + 1
                            /\ phase' = "ready"
                       ELSE /\ UNCHANGED repairs
                            /\ phase' = "done"
                 /\ UNCHANGED <<cancelled, repairsAtCancel>>

Next == StartCheck \/ Cancel \/ ReturnResult \/ HandleFailure
        \/ (phase = "done" /\ UNCHANGED vars)

Spec == Init /\ [][Next]_vars

NoRepairAfterCancel == cancelled => repairs = repairsAtCancel
WithinRepairBudget == repairs <= RepairBudget
=============================================================================
