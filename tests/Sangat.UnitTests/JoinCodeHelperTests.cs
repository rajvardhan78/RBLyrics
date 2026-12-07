using Sangat.Domain;
using Xunit;

namespace Sangat.UnitTests;

public class JoinCodeHelperTests
{
    [Fact]
    public void Generate_Produces10CharCodeFromUnambiguousAlphabet()
    {
        var forbidden = new HashSet<char>(['0', 'O', 'o', '1', 'I', 'i', 'L', 'l']);
        for (var i = 0; i < 100; i++)
        {
            var code = JoinCodeHelper.Generate();
            Assert.Equal(10, code.Length);
            Assert.All(code, ch =>
            {
                Assert.Contains(ch, JoinCodeHelper.Alphabet);
                Assert.DoesNotContain(ch, forbidden);
            });
        }
    }

    [Fact]
    public void Format_FormatsAsThreeFourThree()
    {
        var formatted = JoinCodeHelper.Format("abcdefghjk");
        Assert.Equal("abc-defg-hjk", formatted);
    }

    [Theory]
    [InlineData("abc-defg-hjk", true, "abcdefghjk")]
    [InlineData("ABC DEFG HJK", true, "abcdefghjk")]
    [InlineData("abcdefghjk", true, "abcdefghjk")]
    [InlineData("abc0efghjk", false, "")]
    [InlineData("abc1efghjk", false, "")]
    [InlineData("abcieffhjk", false, "")]
    [InlineData("abcleffhjk", false, "")]
    [InlineData("abcoeffhjk", false, "")]
    [InlineData("short", false, "")]
    public void TryNormalize_ValidatesAndNormalizes(string input, bool expectedValid, string expectedNormalized)
    {
        var ok = JoinCodeHelper.TryNormalize(input, out var normalized);
        Assert.Equal(expectedValid, ok);
        Assert.Equal(expectedNormalized, normalized);
    }
}
