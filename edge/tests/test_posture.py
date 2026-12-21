from aec_edge.posture import Pose, Tracker, posture

UP = Pose((0.5, 0.3), (0.5, 0.6), 0.9)
LYING = Pose((0.3, 0.8), (0.6, 0.82), 0.9)


def test_posture():
    assert posture(UP) == "upright"
    assert posture(LYING) == "lying"
    assert posture(Pose((0.3, 0.8), (0.6, 0.82), 0.2)) == "unknown"


def test_fast_transition_is_possible_fall():
    t = Tracker()
    assert t.update(UP, 0.0) is None
    assert t.update(LYING, 1.0) == "fall"


def test_lying_out_of_bed_becomes_on_floor_once():
    t = Tracker()
    assert t.update(LYING, 0.0) is None
    assert t.update(LYING, 6.0) == "person_on_floor"
    assert t.update(LYING, 7.0) is None  # cooldown


def test_lying_on_bed_is_ignored():
    t = Tracker(bed_zones=[[0.2, 0.7, 0.6, 0.25]])
    t.update(UP, 0.0)
    assert t.update(LYING, 1.0) is None
    assert t.update(LYING, 10.0) is None
