// A year of daily readings, grouped by church season so the plan moves with Easter.
// Each entry is "reference|theme". The first entry in a list is the first day of that season,
// and each list covers the longest its season can be, so no passage repeats within a year.
const ADVENT = [
  'Isaiah 2:2-5|Walk in the Light', 'Romans 13:11-12|Time to Wake Up', 'Isaiah 11:1-5|A Shoot from Jesse',
  'Psalm 25:4-7|Teach Me Your Paths', 'Isaiah 40:9-11|Here Is Your God', 'Luke 3:4-6|A Voice in the Wilderness',
  'Micah 5:2-4|Out of Bethlehem', 'Isaiah 12:2-4|With Joy Draw Water', 'Mark 13:33-37|Keep Watch',
  'Isaiah 35:1-4|The Desert Shall Bloom', 'James 5:7-8|Patient Like the Farmer', 'Malachi 3:1-3|The Refiner’s Fire',
  'Psalm 80:17-19|Restore Us, O God', 'Isaiah 9:6-7|A Child Is Born', 'Luke 1:11-14|Prayers Remembered',
  'Zephaniah 3:14-17|He Sings Over You', '1 Thessalonians 5:16-18|Rejoice Always', 'Luke 1:26-33|A Word to Mary',
  'Luke 1:34-38|Let It Be', 'Luke 1:39-45|Blessed Is She Who Believed', 'Luke 1:46-50|My Soul Magnifies the Lord',
  'Luke 1:51-55|He Lifts the Lowly', 'Luke 1:67-75|Blessed Be the Lord', 'Luke 1:76-79|The Dawn from on High',
  'Matthew 1:18-21|Joseph’s Obedience', 'Psalm 24:7-10|Lift Up Your Heads', 'Isaiah 7:13-14|The Sign of Immanuel',
  'Revelation 22:16-20|Come, Lord Jesus',
];

const CHRISTMAS = [
  'Luke 2:10-11|Good News of Great Joy', 'Luke 2:15-20|The Shepherds Return', 'John 1:14-18|The Word Became Flesh',
  'Matthew 2:13-15|Refuge in Egypt', 'Titus 2:11-14|Grace Has Appeared', 'Luke 2:25-32|Simeon’s Song',
  'Luke 2:36-38|Anna Gives Thanks', 'Lamentations 3:22-24|New Every Morning', 'Galatians 4:4-7|No Longer Slaves but Children',
  'Hebrews 1:1-3|He Has Spoken by His Son', 'Luke 2:41-49|In My Father’s House', 'Luke 2:51-52|Growing in Wisdom',
];

const EPIPHANY = [
  'Matthew 2:9-11|Gifts for the King', 'Isaiah 60:1-3|Arise, Shine', 'John 1:1-5|Light in the Darkness',
  'Matthew 3:13-17|My Beloved Son', 'Isaiah 42:1-4|The Gentle Servant', 'John 1:29-34|Behold the Lamb of God',
  'John 1:35-39|Come and See', 'John 1:43-46|Can Anything Good Come from Nazareth?', 'Mark 1:14-18|Follow Me',
  'Luke 5:4-8|Into Deep Water', 'Matthew 4:12-16|A Great Light', 'Isaiah 43:1-3|Called by Name',
  'John 2:1-5|Do Whatever He Tells You', 'John 2:7-11|The Best Wine', 'Luke 4:16-21|Good News to the Poor',
  '1 Samuel 3:7-10|Speak, Lord', 'Jeremiah 1:4-8|Do Not Say, I Am Too Young', 'Isaiah 6:5-8|Here Am I, Send Me',
  'Matthew 5:1-6|Blessed Are the Poor in Spirit', 'Matthew 5:7-12|Blessed Are the Peacemakers', 'Matthew 5:13-16|Salt and Light',
  'Matthew 5:21-24|First Be Reconciled', 'Matthew 5:43-48|Love Your Enemies', 'Matthew 6:19-21|Where Your Treasure Is',
  'Matthew 6:25-27|Look at the Birds', 'Matthew 6:31-34|Seek First the Kingdom', 'Matthew 7:7-11|Ask, Seek, Knock',
  'Matthew 7:24-27|A House on the Rock', 'Mark 1:35-39|A Solitary Place', 'Mark 1:40-42|I Am Willing',
  'Mark 2:3-5|Friends Who Carry', 'Mark 2:15-17|A Physician for the Sick', 'Mark 4:3-9|The Sower',
  'Mark 4:30-32|A Mustard Seed', 'Mark 4:37-41|Peace, Be Still', 'Mark 5:25-34|Daughter, Your Faith Has Healed You',
  'Mark 5:35-42|Do Not Fear, Only Believe', 'Mark 6:30-34|Come Away and Rest', 'Matthew 14:15-20|Five Loaves and Two Fish',
  'Matthew 14:27-32|Peter on the Water', 'Mark 7:31-35|Be Opened', 'Mark 9:21-24|Help My Unbelief',
  'John 3:1-6|Born from Above', 'John 3:16|A Love That Gives', 'John 4:7-14|Living Water',
  'John 4:28-30|Come, See a Man', 'John 4:46-51|Your Son Will Live', 'John 5:5-8|Rise and Walk',
  'John 6:32-35|The Bread of Life', 'John 6:66-69|To Whom Shall We Go?', 'John 8:12|The Light of the World',
  'John 9:1-7|That God’s Works Be Displayed', 'John 10:1-5|The Shepherd’s Voice', 'Psalm 67:1-4|Let the Nations Be Glad',
  'Isaiah 49:5-6|A Light to the Nations', 'Acts 10:34-36|God Shows No Partiality', 'Ephesians 3:4-9|The Mystery Made Known',
  'Psalm 27:1-4|My Light and My Salvation', '2 Corinthians 4:5-7|Treasure in Clay Jars', '1 John 1:5-7|Walk in the Light Together',
  'Exodus 34:29-32|A Shining Face', '2 Corinthians 3:17-18|From Glory to Glory', 'Matthew 17:1-5|On the Mountain',
  'Matthew 17:6-8|Jesus Only',
];

const LENT = [
  'Joel 2:12-13|Return to Me', 'Psalm 51:1-4|Have Mercy on Me', 'Psalm 51:10-12|Create in Me a Clean Heart',
  'Isaiah 58:6-9|The Fast God Chooses', 'Matthew 4:1-4|Not by Bread Alone', 'Matthew 4:5-11|Worship God Only',
  'Matthew 6:5-8|Pray in Secret', 'Matthew 6:9-13|Our Father', 'Matthew 6:16-18|When You Fast',
  'Genesis 3:8-10|Where Are You?', 'Psalm 32:1-5|The Joy of Forgiveness', 'Hebrews 4:14-16|Approach with Confidence',
  'Luke 9:23-25|Take Up Your Cross', 'Genesis 12:1-3|Go to the Land I Will Show You', 'Exodus 3:1-6|Holy Ground',
  'Exodus 14:13-14|The Lord Will Fight for You', 'Exodus 16:13-18|Bread for the Day', 'Exodus 17:3-6|Water from the Rock',
  'Deuteronomy 8:2-3|Remember the Way', 'Exodus 20:1-6|No Other Gods', 'Psalm 139:23-24|Search Me, O God',
  'Luke 15:4-7|The Lost Sheep', 'Luke 15:11-16|The Far Country', 'Luke 15:17-24|While He Was Far Off',
  'Luke 15:28-32|The Elder Brother', 'Luke 18:9-14|Two Men at Prayer', 'Luke 19:1-6|Zacchaeus, Come Down',
  'Luke 19:7-10|Salvation Has Come to This House', 'John 8:3-11|Neither Do I Condemn You', 'Luke 13:6-9|One More Year',
  'Psalm 130:1-6|Out of the Depths', 'Ezekiel 36:25-27|A New Heart', 'Ezekiel 37:1-6|Can These Bones Live?',
  'John 11:21-27|I Am the Resurrection', 'John 11:32-36|Jesus Wept', 'John 11:38-44|Lazarus, Come Out',
  'Jeremiah 31:31-34|A New Covenant', 'John 12:20-26|A Grain of Wheat', 'Mark 10:42-45|A Ransom for Many',
];

const HOLY_WEEK = [
  'Matthew 21:1-11|Welcoming the King', 'John 12:1-8|Costly Perfume', 'Mark 11:15-17|A House of Prayer',
  'Matthew 26:14-16|Thirty Pieces of Silver', 'John 13:3-9|He Washed Their Feet', 'Isaiah 53:4-6|The Suffering Servant',
  'Matthew 27:57-61|Waiting at the Tomb',
];

const EASTER = [
  'Matthew 28:5-6|He Is Risen', 'John 20:11-16|He Called Her Name', 'John 20:17-18|I Have Seen the Lord',
  'Luke 24:13-17|On the Emmaus Road', 'Luke 24:25-29|Stay with Us', 'Luke 24:30-35|Known in the Breaking of Bread',
  'Luke 24:36-43|Peace Be with You', 'John 20:24-29|My Lord and My God', 'John 20:19-23|As the Father Has Sent Me',
  'John 21:1-6|Cast the Net Again', 'John 21:9-14|Come and Have Breakfast', 'John 21:15-17|Feed My Sheep',
  '1 Corinthians 15:3-8|Of First Importance', '1 Corinthians 15:20-22|The Firstfruits', '1 Corinthians 15:54-58|Death Is Swallowed Up',
  '1 Peter 1:3-5|A Living Hope', '1 Peter 1:6-9|Faith Tested by Fire', 'Romans 6:3-5|Raised to New Life',
  'Romans 6:8-11|Alive to God', 'Colossians 3:1-4|Set Your Hearts Above', 'Philippians 3:7-11|The Power of His Resurrection',
  'Psalm 118:19-24|This Is the Day', 'Psalm 16:7-11|The Path of Life', 'Psalm 30:4-5|Joy Comes in the Morning',
  'John 10:11-15|The Good Shepherd', 'John 10:27-30|No One Can Snatch Them', 'Psalm 23:1-4|The Shepherd in the Valley',
  'Psalm 23:5-6|A Table Prepared', 'Acts 3:1-8|What I Have I Give You', 'Acts 4:32-35|One Heart and Soul',
  'Acts 4:11-13|They Had Been with Jesus', 'Acts 5:27-32|We Must Obey God', 'Acts 9:3-9|A Light on the Damascus Road',
  'Acts 9:36-42|Tabitha, Get Up', 'Acts 16:13-15|Lydia’s Open Heart', 'Acts 16:25-31|Songs at Midnight',
  'John 14:1-4|Let Not Your Heart Be Troubled', 'John 14:5-7|The Way, the Truth and the Life', 'John 15:1-5|Abide in the Vine',
  'John 15:9-12|Remain in My Love', 'John 15:13-17|I Have Called You Friends', '1 John 3:1-3|See What Love',
  'Revelation 1:17-18|The Living One', 'Revelation 21:1-5|All Things New', 'John 16:20-22|Sorrow Turned to Joy',
  'John 16:31-33|Take Heart', 'John 14:15-18|Another Helper', 'John 17:20-23|That They May Be One',
  'Acts 1:12-14|Together in Prayer',
];

const PENTECOST = ['Acts 2:1-4|Filled with the Spirit'];

const ORDINARY_TIME = [
  // The gift of the Spirit
  'Acts 2:14-18|I Will Pour Out My Spirit', 'Acts 2:37-41|Cut to the Heart', 'Acts 2:42-47|A Shared Life',
  'Romans 8:12-14|Led by the Spirit', '1 Corinthians 12:4-7|Many Gifts, One Spirit', 'Galatians 5:22-23|Fruit That Others Experience',
  // Growing in grace
  'Ephesians 2:4-7|Rich in Mercy', 'Ephesians 2:8-10|Saved by Grace', 'Romans 5:1-5|Peace with God',
  'Romans 5:6-8|While We Were Still Sinners', 'Romans 3:22-24|All Have Sinned, All Are Offered Grace', 'Titus 3:4-7|Washed and Renewed',
  'Lamentations 3:25-26|Wait Quietly',
  // The words of the Psalms
  'Psalm 1:1-3|Roots by the Water', 'Psalm 8:3-9|What Are Human Beings?', 'Psalm 19:1-4|The Heavens Declare',
  'Psalm 19:7-10|Sweeter than Honey', 'Psalm 34:1-4|I Sought the Lord', 'Psalm 34:17-19|Near to the Brokenhearted',
  'Psalm 100:1-5|Enter with Thanksgiving',
  // Creation and beginnings
  'Genesis 1:26-31|In God’s Image', 'Genesis 2:1-3|God Rested', 'Genesis 2:15-18|Not Good to Be Alone',
  'Genesis 4:8-10|My Brother’s Keeper', 'Genesis 9:12-16|The Bow in the Clouds', 'Genesis 15:3-6|Count the Stars',
  'Genesis 18:10-14|Is Anything Too Hard for the Lord?',
  // The family of promise
  'Genesis 21:17-20|God Hears the Child', 'Genesis 22:9-14|The Lord Will Provide', 'Genesis 28:12-17|Surely the Lord Is in This Place',
  'Genesis 32:24-30|Wrestling for a Blessing', 'Genesis 33:1-4|Brothers Embrace', 'Genesis 39:20-23|The Lord Was with Joseph',
  'Genesis 50:18-21|God Meant It for Good',
  // Wisdom for each day
  'Proverbs 3:5-6|The Next Step', 'Proverbs 4:20-23|Guard Your Heart', 'Proverbs 11:24-25|A Generous Person',
  'Proverbs 15:1-4|A Gentle Answer', 'Proverbs 16:1-3|Commit Your Work', 'Proverbs 27:17|Iron Sharpens Iron',
  'Proverbs 31:25-31|Strength and Dignity',
  // Paul's letter to Rome
  'Romans 1:16-17|Not Ashamed of the Gospel', 'Romans 8:1-4|No Condemnation', 'Romans 8:26-27|The Spirit Helps Us Pray',
  'Romans 8:28|God Is Still at Work', 'Romans 8:35-39|Nothing Can Separate Us', 'Romans 10:13-15|Beautiful Feet',
  'Romans 11:33-36|The Depth of God’s Riches',
  // Living as Christ's body
  'Romans 12:1-2|Worship in Ordinary Choices', 'Romans 12:3-8|Different Gifts', 'Romans 12:9-13|Love Must Be Sincere',
  'Romans 12:17-21|Overcome Evil with Good', 'Romans 14:7-9|We Belong to the Lord', 'Romans 15:5-7|Welcome One Another',
  'Romans 15:13|Overflow with Hope',
  // Leaders God called
  'Exodus 4:10-12|I Will Help You Speak', 'Exodus 18:17-23|Share the Load', 'Exodus 33:14-17|My Presence Will Go with You',
  'Numbers 6:22-26|The Lord Bless You', 'Joshua 1:9|Courage with Company', 'Joshua 24:14-15|Choose This Day',
  'Judges 6:12-16|Go in the Strength You Have',
  // Ruth, Hannah and Samuel
  'Ruth 1:15-18|Where You Go I Will Go', 'Ruth 2:8-12|Under His Wings', 'Ruth 4:13-17|A Family Restored',
  '1 Samuel 1:10-16|Pouring Out My Soul', '1 Samuel 1:24-28|Given to the Lord', '1 Samuel 7:10-12|Thus Far the Lord Has Helped Us',
  '1 Samuel 16:6-7|The Lord Looks at the Heart',
  // David and Solomon
  '1 Samuel 17:45-47|In the Name of the Lord', '1 Samuel 24:8-12|Mercy in the Cave', '2 Samuel 7:18-22|Who Am I, O Lord?',
  '2 Samuel 9:6-8|A Place at the Table', '1 Kings 3:7-10|An Understanding Heart', '1 Kings 8:27-30|A House for Your Name',
  '1 Chronicles 29:10-14|All Things Come from You',
  // Elijah and Elisha
  '1 Kings 17:8-14|The Jar of Flour', '1 Kings 18:36-39|The Lord, He Is God', '1 Kings 19:4-8|Get Up and Eat',
  '1 Kings 19:9-13|A Gentle Whisper', '2 Kings 2:9-12|A Double Portion', '2 Kings 4:1-7|What Do You Have in Your House?',
  '2 Kings 5:9-14|Wash and Be Clean',
  // The mind of Christ
  'Philippians 1:3-6|He Will Complete It', 'Philippians 1:20-21|To Live Is Christ', 'Philippians 2:1-4|Consider Others',
  'Philippians 2:5-11|The Mind of Christ', 'Philippians 3:12-14|Press On', 'Philippians 4:6-7|Name Your Concern',
  'Philippians 4:10-13|The Secret of Contentment',
  // Stories Jesus told
  'Luke 10:30-37|Go and Do Likewise', 'Luke 11:5-8|A Friend at Midnight', 'Luke 12:16-21|Rich Toward God',
  'Luke 14:16-23|The Great Banquet', 'Luke 16:19-25|The Man at the Gate', 'Luke 18:1-8|Pray and Never Give Up',
  'Matthew 13:44-46|Treasure in a Field',
  // More of his parables
  'Matthew 13:24-30|Wheat and Weeds', 'Matthew 13:31-33|Yeast in the Dough', 'Matthew 18:21-27|Seventy Times Seven',
  'Matthew 20:8-15|The Generous Landowner', 'Matthew 25:14-21|Well Done, Faithful Servant', 'Matthew 25:34-40|The Least of These',
  'Luke 7:41-47|She Loved Much',
  // Strength in God
  'Psalm 27:13-14|Wait for the Lord', 'Psalm 37:3-7|Trust and Do Good', 'Psalm 42:1-5|Hope in God',
  'Psalm 46:1-3|A Very Present Help', 'Psalm 46:8-11|Be Still', 'Psalm 62:5-8|My Rock and Refuge',
  'Psalm 63:1-5|My Soul Thirsts',
  // Encouragement for the weary
  'Isaiah 40:28-30|He Does Not Grow Weary', 'Isaiah 40:31|Strength for the Walk', 'Isaiah 41:9-10|Do Not Fear',
  'Isaiah 43:18-19|A New Thing', 'Isaiah 46:3-4|Carried to Old Age', 'Isaiah 49:14-16|Engraved on My Palms',
  'Isaiah 55:1-3|Come to the Waters',
  // Love at work
  '1 Corinthians 1:26-31|God Chose the Weak', '1 Corinthians 3:6-9|God Gives the Growth', '1 Corinthians 12:14-20|One Body, Many Parts',
  '1 Corinthians 12:24-27|If One Member Suffers', '1 Corinthians 13:1-3|Without Love', '1 Corinthians 13:4-7|Love in the Next Conversation',
  '1 Corinthians 13:8-13|The Greatest Is Love',
  // Comfort and new creation
  '2 Corinthians 1:3-5|Comfort to Share', '2 Corinthians 4:16-18|Renewed Day by Day', '2 Corinthians 5:16-19|A New Creation',
  '2 Corinthians 8:1-5|Generous out of Poverty', '2 Corinthians 9:6-8|A Cheerful Giver', '2 Corinthians 12:7-10|My Grace Is Sufficient',
  'Galatians 2:19-20|Christ Lives in Me',
  // Freedom and service
  'Galatians 3:26-28|All One in Christ', 'Galatians 5:13-15|Free to Serve', 'Galatians 6:1-2|Bear One Another’s Burdens',
  'Galatians 6:7-10|Do Not Grow Weary', 'Ephesians 1:15-19|Eyes of the Heart', 'Ephesians 2:13-18|He Is Our Peace',
  'Ephesians 3:14-19|Rooted in Love',
  // Growing up into Christ
  'Ephesians 3:20-21|A Prayer Larger than Our Plans', 'Ephesians 4:1-6|One Lord, One Faith', 'Ephesians 4:11-16|Growing Up into Christ',
  'Ephesians 4:29-32|Words That Build Up', 'Ephesians 5:15-20|Making the Most of the Time', 'Ephesians 6:1-4|Parents and Children',
  'Ephesians 6:10-13|The Armour of God',
  // Prophets of justice and mercy
  'Amos 5:21-24|Let Justice Roll Down', 'Micah 6:6-8|What the Lord Requires', 'Hosea 11:1-4|Cords of Kindness',
  'Hosea 6:1-3|Let Us Press On to Know the Lord', 'Jonah 2:1-7|A Prayer from the Deep', 'Jonah 4:6-11|Should I Not Be Concerned?',
  'Habakkuk 3:17-19|Yet I Will Rejoice',
  // Hope for God's people
  'Jeremiah 17:7-8|A Tree by the Stream', 'Jeremiah 18:1-6|In the Potter’s Hands', 'Jeremiah 29:4-7|Seek the Peace of the City',
  'Jeremiah 29:11-13|Plans for a Future', 'Ezekiel 34:11-16|I Will Seek the Lost', 'Haggai 2:4-9|Be Strong and Work',
  'Zechariah 4:6-10|Not by Might',
  // Faith under pressure
  'Daniel 1:8-15|Resolved in His Heart', 'Daniel 3:16-18|Even If He Does Not', 'Daniel 6:10-13|Windows Open in Prayer',
  'Esther 4:13-16|For Such a Time as This', 'Nehemiah 2:17-20|Let Us Rise and Build', 'Nehemiah 8:9-10|The Joy of the Lord',
  'Job 19:23-27|My Redeemer Lives',
  // Letters to Timothy
  'Colossians 1:15-20|In Him All Things Hold Together', 'Colossians 3:12-17|Clothe Yourself with Compassion', '1 Thessalonians 4:9-12|Love More and More',
  '1 Timothy 1:12-16|Mercy for the Worst', '1 Timothy 4:12-16|Set an Example', '2 Timothy 1:5-7|Fan the Flame',
  '2 Timothy 3:14-17|Breathed Out by God',
  // Faith that endures
  'Hebrews 10:23-25|Spur One Another On', 'Hebrews 11:1-3|The Assurance of Things Hoped For', 'Hebrews 11:8-10|Not Knowing Where He Was Going',
  'Hebrews 12:1-2|Lay Down a Weight', 'Hebrews 13:1-3|Entertaining Angels', 'Hebrews 13:5-8|Never Will I Leave You',
  'Hebrews 13:15-16|A Sacrifice of Praise',
  // Faith that works
  'James 1:2-5|Ask for Wisdom', 'James 1:19-22|Quick to Listen', 'James 2:14-17|Faith with Works',
  'James 3:3-10|The Small Fire of the Tongue', 'James 3:13-18|Wisdom from Above', 'James 4:7-10|Draw Near to God',
  'James 5:13-16|The Prayer of Faith',
  // Living stones
  '1 Peter 2:4-6|Living Stones', '1 Peter 2:9-10|A Royal Priesthood', '1 Peter 3:13-16|A Reason for the Hope',
  '1 Peter 4:8-11|Stewards of Grace', '1 Peter 5:7|Bring the Worry with You', '2 Peter 1:3-8|Add to Your Faith',
  '1 John 4:7-12|Beloved, Let Us Love',
  // Shelter and praise
  'Psalm 84:1-4|How Lovely Is Your Dwelling Place', 'Psalm 91:1-4|A Place of Shelter', 'Psalm 103:1-5|Forget Not His Benefits',
  'Psalm 103:8-14|As a Father Has Compassion', 'Psalm 107:1-9|Let the Redeemed Say So', 'Psalm 121:1-8|My Help Comes from the Lord',
  'Psalm 126:1-6|Sow in Tears, Reap in Joy',
  // The home and the harvest
  'Psalm 127:1-5|Unless the Lord Builds the House', 'Psalm 133:1-3|How Good Is Unity', 'Psalm 145:8-13|Gracious and Compassionate',
  'Deuteronomy 6:4-9|Teach Them to Your Children', 'Deuteronomy 26:8-11|The First of the Harvest', 'Deuteronomy 31:7-8|He Goes Before You',
  'Matthew 11:28-30|Learn His Gentleness',
  // Saints and the coming kingdom
  'Hebrews 12:22-24|The City of the Living God', '1 Thessalonians 4:13-18|Grieve with Hope', 'Revelation 3:7-12|An Open Door',
  'Revelation 7:9-12|A Great Multitude', 'Revelation 7:13-17|Every Tear Wiped Away', 'Revelation 19:6-9|The Lord Almighty Reigns',
  'Jude 1:20-25|Able to Keep You from Falling',
];

export const readingPlan: Record<string, string[]> = {
  ADVENT, CHRISTMAS, EPIPHANY, LENT, HOLY_WEEK, EASTER, PENTECOST, ORDINARY_TIME,
};
