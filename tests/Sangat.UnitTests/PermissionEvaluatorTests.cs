using Sangat.Domain;
using Xunit;

namespace Sangat.UnitTests;

public class PermissionEvaluatorTests
{
    [Fact]
    public void RoleMatrix_MatchesSpecification()
    {
        Assert.True(PermissionEvaluator.CanManageGroup(GroupRole.Admin));
        Assert.False(PermissionEvaluator.CanManageGroup(GroupRole.Editor));
        Assert.False(PermissionEvaluator.CanManageGroup(GroupRole.Singer));

        Assert.True(PermissionEvaluator.CanEditShowContent(GroupRole.Admin));
        Assert.True(PermissionEvaluator.CanEditShowContent(GroupRole.Editor));
        Assert.False(PermissionEvaluator.CanEditShowContent(GroupRole.Singer));

        Assert.True(PermissionEvaluator.CanStartOrEndShow(GroupRole.Admin, false));
        Assert.True(PermissionEvaluator.CanStartOrEndShow(GroupRole.Singer, true));
        Assert.False(PermissionEvaluator.CanStartOrEndShow(GroupRole.Singer, false));
        Assert.False(PermissionEvaluator.CanStartOrEndShow(GroupRole.Editor, false));

        Assert.True(PermissionEvaluator.CanControlPositionOrCues(MembershipStatus.Active));
        Assert.False(PermissionEvaluator.CanControlPositionOrCues(MembershipStatus.Pending));
        Assert.False(PermissionEvaluator.CanControlPositionOrCues(MembershipStatus.Removed));

        Assert.True(PermissionEvaluator.CanRequestSharedPosition(MembershipStatus.Active));
        Assert.False(PermissionEvaluator.CanRequestSharedPosition(MembershipStatus.Pending));
        Assert.False(PermissionEvaluator.CanRequestSharedPosition(MembershipStatus.Removed));

        Assert.True(PermissionEvaluator.CanAssignOrTakeControl(GroupRole.Admin));
        Assert.False(PermissionEvaluator.CanAssignOrTakeControl(GroupRole.Editor));
        Assert.False(PermissionEvaluator.CanAssignOrTakeControl(GroupRole.Singer));

        Assert.True(PermissionEvaluator.CanModifyShowWhenStatusIs(ShowStatus.Draft));
        Assert.True(PermissionEvaluator.CanModifyShowWhenStatusIs(ShowStatus.Ready));
        Assert.False(PermissionEvaluator.CanModifyShowWhenStatusIs(ShowStatus.Live));
    }
}
