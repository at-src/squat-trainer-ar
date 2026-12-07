import {scenariosIndex} from "Leaf.lspkg/Scenarios/decorator/ScenarioIndexDecorator"
import {ScenarioMetadata} from "Leaf.lspkg/Scenarios/scenario/ScenarioMetadata"
import {Rep42Scenario} from "./Rep42Scenario"
import {ShallowRepScenario} from "./ShallowRepScenario"
import {DragBarScenario} from "./DragBarScenario"
import {DepthDropChartScenario} from "./DepthDropChartScenario"
import {AutoEndSetScenario} from "./AutoEndSetScenario"
import {GhostReplayScenario} from "./GhostReplayScenario"
import {LeanScenario} from "./LeanScenario"
import {GhostButtonReachScenario} from "./GhostButtonReachScenario"
import {GhostInViewScenario} from "./GhostInViewScenario"
import {WallSitScenario} from "./WallSitScenario"
import {LungeScenario} from "./LungeScenario"
import {GhostSyncScenario} from "./GhostSyncScenario"

// Registers the squat trainer LEAF scenarios.
@component
export class LeafIndex extends BaseScriptComponent {
  @scenariosIndex
  static scenariosIndex: ScenarioMetadata[] = [
    {id: "c1-rep-42cm", typename: Rep42Scenario.getTypeName()},
    {id: "c2-shallow-28cm", typename: ShallowRepScenario.getTypeName()},
    {id: "c3-drag-bar-target", typename: DragBarScenario.getTypeName()},
    {id: "c4-end-set-chart-depth-drop", typename: DepthDropChartScenario.getTypeName()},
    {id: "c5-ghost-replay", typename: GhostReplayScenario.getTypeName()},
    {id: "c6-lean-forward-40cm", typename: LeanScenario.getTypeName()},
    {id: "extra-auto-end-set-8s", typename: AutoEndSetScenario.getTypeName()},
    {id: "extra-ik-ghost-button-reach", typename: GhostButtonReachScenario.getTypeName()},
    {id: "ghost-in-camera-view", typename: GhostInViewScenario.getTypeName()},
    {id: "wallsit-stops-on-rise", typename: WallSitScenario.getTypeName()},
    {id: "lunge-left-right-counts", typename: LungeScenario.getTypeName()},
    {id: "ghost-sync-with-user", typename: GhostSyncScenario.getTypeName()},
  ]
}
